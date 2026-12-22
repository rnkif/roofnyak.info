package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

var sites = []string{
	"youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com", "ytimg.com", "ggpht.com", "googleusercontent.com",
	"tiktok.com", "tiktokcdn.com", "tiktokcdn-us.com", "tiktokv.com", "tiktokv.us", "ibytedtos.com", "byteoversea.com",
	"instagram.com", "cdninstagram.com", "facebook.com", "fbcdn.net",
	"twitter.com", "x.com", "twimg.com", "bsky.app", "bsky.network",
	"reddit.com", "redd.it", "redditmedia.com", "redditstatic.com",
	"soundcloud.com", "sndcdn.com", "bandcamp.com", "bcbits.com",
	"twitch.tv", "ttvnw.net", "jtvnw.net", "kick.com",
	"vimeo.com", "vimeocdn.com", "dailymotion.com", "dmcdn.net", "streamable.com",
	"pinterest.com", "pinimg.com", "bilibili.com", "bilivideo.com", "hdslb.com",
}

var hopHeaders = map[string]bool{
	"connection": true, "keep-alive": true, "proxy-connection": true, "proxy-authorization": true, "te": true,
	"trailer": true, "transfer-encoding": true, "upgrade": true, "host": true, "content-length": true, "accept-encoding": true,
}

var blocked = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("fec0::/10"),
}

const exposed = "X-Ytdlp-Status, X-Ytdlp-Reason, X-Ytdlp-Response-Headers"

type limiter struct {
	mu     sync.Mutex
	counts map[string]int
	max    int
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.counts[key]++
	return l.counts[key] <= l.max
}

func (l *limiter) reset() {
	for range time.Tick(10 * time.Minute) {
		l.mu.Lock()
		l.counts = map[string]int{}
		l.mu.Unlock()
	}
}

func private(addr netip.Addr) bool {
	addr = addr.Unmap()
	if addr.Is6() {
		bytes := addr.As16()
		if bytes[0] == 0x20 && bytes[1] == 0x02 {
			return private(netip.AddrFrom4([4]byte{bytes[2], bytes[3], bytes[4], bytes[5]}))
		}
		if netip.MustParsePrefix("64:ff9b::/96").Contains(addr) {
			return private(netip.AddrFrom4([4]byte{bytes[12], bytes[13], bytes[14], bytes[15]}))
		}
	}
	if addr.IsLoopback() || addr.IsPrivate() || addr.IsUnspecified() || addr.IsLinkLocalUnicast() || addr.IsLinkLocalMulticast() || addr.IsInterfaceLocalMulticast() || addr.IsMulticast() {
		return true
	}
	for _, prefix := range blocked {
		if prefix.Contains(addr) {
			return true
		}
	}
	return false
}

func allowedSite(host string) bool {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	for _, site := range sites {
		if host == site || strings.HasSuffix(host, "."+site) {
			return true
		}
	}
	return false
}

func asciiJSON(value any) string {
	raw, _ := json.Marshal(value)
	var out strings.Builder
	for _, r := range string(raw) {
		switch {
		case r < 0x80:
			out.WriteRune(r)
		case r > 0xffff:
			r -= 0x10000
			fmt.Fprintf(&out, "\\u%04x\\u%04x", 0xd800+(r>>10), 0xdc00+(r&0x3ff))
		default:
			fmt.Fprintf(&out, "\\u%04x", r)
		}
	}
	return out.String()
}

func responseHeaders(header http.Header) [][2]string {
	names := make([]string, 0, len(header))
	for name := range header {
		names = append(names, strings.ToLower(name))
	}
	sort.Strings(names)
	pairs := [][2]string{}
	for _, name := range names {
		values := header.Values(name)
		if name == "set-cookie" {
			for _, value := range values {
				pairs = append(pairs, [2]string{name, value})
			}
			continue
		}
		pairs = append(pairs, [2]string{name, strings.Join(values, ", ")})
	}
	return pairs
}

func clientKey(r *http.Request) string {
	if ip := r.Header.Get("CF-Connecting-IP"); ip != "" {
		return ip
	}
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		return strings.TrimSpace(strings.Split(forwarded, ",")[0])
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	return host
}

func main() {
	origins := map[string]bool{}
	for _, origin := range strings.Split(env("ALLOWED_ORIGINS", "https://roofnyak.info"), ",") {
		if origin = strings.TrimSpace(origin); origin != "" {
			origins[origin] = true
		}
	}
	for _, site := range strings.Split(os.Getenv("EXTRA_SITES"), ",") {
		if site = strings.TrimSpace(site); site != "" {
			sites = append(sites, site)
		}
	}
	accessKey := os.Getenv("ACCESS_KEY")
	maxRequests, err := strconv.Atoi(env("REQUESTS_PER_10_MIN", "3000"))
	if err != nil {
		log.Fatal("REQUESTS_PER_10_MIN must be a number")
	}
	limits := &limiter{counts: map[string]int{}, max: maxRequests}
	go limits.reset()

	dialer := &net.Dialer{
		Timeout: 15 * time.Second,
		Control: func(network, address string, _ syscall.RawConn) error {
			addrPort, err := netip.ParseAddrPort(address)
			if err != nil || private(addrPort.Addr()) {
				return errors.New("private targets are not allowed")
			}
			return nil
		},
	}
	client := &http.Client{
		Transport: &http.Transport{
			DialContext:           dialer.DialContext,
			ForceAttemptHTTP2:     true,
			TLSHandshakeTimeout:   15 * time.Second,
			ResponseHeaderTimeout: 60 * time.Second,
			IdleConnTimeout:       90 * time.Second,
			MaxIdleConnsPerHost:   16,
		},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if !origins[origin] {
			http.Error(w, "Origin not allowed", http.StatusForbidden)
			return
		}
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", origin)
		h.Set("Access-Control-Expose-Headers", exposed)
		h.Set("Vary", "Origin")
		if r.Method == http.MethodOptions {
			method := r.Header.Get("Access-Control-Request-Method")
			if method == "" {
				method = "*"
			}
			h.Set("Access-Control-Allow-Methods", method)
			h.Set("Access-Control-Allow-Headers", "X-Ytdlp-Headers, X-Ytdlp-Key")
			h.Set("Access-Control-Max-Age", "86400")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if accessKey != "" && r.Header.Get("X-Ytdlp-Key") != accessKey {
			http.Error(w, "Invalid access key", http.StatusForbidden)
			return
		}
		if !limits.allow(clientKey(r)) {
			http.Error(w, "Rate limit exceeded", http.StatusTooManyRequests)
			return
		}
		target, err := url.Parse(r.URL.Query().Get("url"))
		if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Hostname() == "" {
			http.Error(w, "Invalid url", http.StatusBadRequest)
			return
		}
		if !allowedSite(target.Hostname()) {
			http.Error(w, target.Hostname()+" is not an allowed site", http.StatusForbidden)
			return
		}
		forwarded := map[string]string{}
		if raw := r.Header.Get("X-Ytdlp-Headers"); raw != "" {
			if err := json.Unmarshal([]byte(raw), &forwarded); err != nil {
				http.Error(w, "Invalid X-Ytdlp-Headers", http.StatusBadRequest)
				return
			}
		}
		var body io.Reader
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			body = r.Body
		}
		request, err := http.NewRequestWithContext(r.Context(), r.Method, target.String(), body)
		if err != nil {
			http.Error(w, "Invalid request", http.StatusBadRequest)
			return
		}
		request.ContentLength = r.ContentLength
		if body == nil {
			request.ContentLength = 0
		}
		for name, value := range forwarded {
			if !hopHeaders[strings.ToLower(name)] {
				request.Header.Set(name, value)
			}
		}
		if _, ok := request.Header["User-Agent"]; !ok {
			request.Header["User-Agent"] = nil
		}
		response, err := client.Do(request)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				return
			}
			http.Error(w, "Fetching the target failed: "+err.Error(), http.StatusBadGateway)
			return
		}
		defer response.Body.Close()
		h.Set("X-Ytdlp-Status", strconv.Itoa(response.StatusCode))
		h.Set("X-Ytdlp-Reason", strings.TrimSpace(strings.TrimPrefix(response.Status, strconv.Itoa(response.StatusCode))))
		h.Set("X-Ytdlp-Response-Headers", asciiJSON(responseHeaders(response.Header)))
		w.WriteHeader(http.StatusOK)
		flusher := http.NewResponseController(w)
		buffer := make([]byte, 256*1024)
		for {
			n, readErr := response.Body.Read(buffer)
			if n > 0 {
				if _, err := w.Write(buffer[:n]); err != nil {
					return
				}
				flusher.Flush()
			}
			if readErr != nil {
				return
			}
		}
	})

	server := &http.Server{
		Addr:              env("LISTEN", "127.0.0.1:8787"),
		Handler:           handler,
		ReadHeaderTimeout: 15 * time.Second,
		IdleTimeout:       65 * time.Second,
	}
	log.Printf("yt-dlp proxy for roofnyak.info on http://%s/", server.Addr)
	log.Fatal(server.ListenAndServe())
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}
