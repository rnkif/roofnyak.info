package main

import (
	"bytes"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	_ "image/gif"
	"image/jpeg"
	"image/png"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

type driveFile struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	MimeType    string `json:"mimeType"`
	CreatedTime string `json:"createdTime"`
	Description string `json:"description"`
	Size        string `json:"size"`
	MD5         string `json:"md5Checksum"`
}

type item struct {
	ID      string `json:"id"`
	File    string `json:"file"`
	Caption string `json:"caption,omitempty"`
	Video   bool   `json:"video"`
	Time    string `json:"time"`
	MD5     string `json:"md5"`
}

type manifest struct {
	Updated string `json:"updated"`
	Items   []item `json:"items"`
}

var client = &http.Client{Timeout: 10 * time.Minute}

var api = "https://www.googleapis.com/drive/v3"

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}

var cameraName = regexp.MustCompile(`(?i)^(img|dsc|dscn|dscf|pxl|vid|mvimg|photo|image|screenshot|screen shot|скріншот|скриншот|знімок екрана|снимок экрана|whatsapp image|whatsapp video|telegram|signal|received|download|unnamed|file)(?:[\s_-]|\d)|^[\d\s_.:()-]+$`)

func caption(file driveFile) string {
	if description := strings.TrimSpace(file.Description); description != "" {
		return description
	}
	name := strings.TrimSpace(strings.TrimSuffix(file.Name, filepath.Ext(file.Name)))
	if cameraName.MatchString(name) {
		return ""
	}
	return name
}

func list(key, folder string) ([]driveFile, error) {
	var files []driveFile
	token := ""
	for {
		query := url.Values{
			"q":         {fmt.Sprintf("'%s' in parents and trashed = false", folder)},
			"fields":    {"nextPageToken,files(id,name,mimeType,createdTime,description,size,md5Checksum)"},
			"pageSize":  {"1000"},
			"orderBy":   {"createdTime desc"},
			"key":       {key},
			"pageToken": {token},
		}
		response, err := client.Get(api + "/files?" + query.Encode())
		if err != nil {
			return nil, err
		}
		body, err := io.ReadAll(response.Body)
		response.Body.Close()
		if err != nil {
			return nil, err
		}
		if response.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("drive list: %s: %s", response.Status, bytes.TrimSpace(body))
		}
		var page struct {
			NextPageToken string      `json:"nextPageToken"`
			Files         []driveFile `json:"files"`
		}
		if err := json.Unmarshal(body, &page); err != nil {
			return nil, err
		}
		files = append(files, page.Files...)
		if page.NextPageToken == "" {
			return files, nil
		}
		token = page.NextPageToken
	}
}

func shrink(source image.Image, maxSide int) image.Image {
	bounds := source.Bounds()
	width, height := bounds.Dx(), bounds.Dy()
	if width <= maxSide && height <= maxSide {
		return nil
	}
	scale := float64(maxSide) / float64(max(width, height))
	newWidth, newHeight := max(1, int(float64(width)*scale)), max(1, int(float64(height)*scale))
	out := image.NewRGBA(image.Rect(0, 0, newWidth, newHeight))
	for y := 0; y < newHeight; y++ {
		y0 := bounds.Min.Y + y*height/newHeight
		y1 := max(y0+1, bounds.Min.Y+(y+1)*height/newHeight)
		for x := 0; x < newWidth; x++ {
			x0 := bounds.Min.X + x*width/newWidth
			x1 := max(x0+1, bounds.Min.X+(x+1)*width/newWidth)
			var r, g, b, a, n uint64
			for sy := y0; sy < y1; sy += max(1, (y1-y0)/4) {
				for sx := x0; sx < x1; sx += max(1, (x1-x0)/4) {
					cr, cg, cb, ca := source.At(sx, sy).RGBA()
					r, g, b, a, n = r+uint64(cr), g+uint64(cg), b+uint64(cb), a+uint64(ca), n+1
				}
			}
			out.Set(x, y, color.RGBA64{uint16(r / n), uint16(g / n), uint16(b / n), uint16(a / n)})
		}
	}
	return out
}

func fetch(key string, file driveFile, dir string, maxSide int) (string, error) {
	response, err := client.Get(api + "/files/" + url.PathEscape(file.ID) + "?alt=media&key=" + url.QueryEscape(key))
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("download %s: %s", file.Name, response.Status)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, 300<<20))
	if err != nil {
		return "", err
	}
	ext := strings.ToLower(filepath.Ext(file.Name))
	if ext == "" {
		ext = map[string]string{"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp", "video/mp4": ".mp4", "video/webm": ".webm"}[file.MimeType]
	}
	if file.MimeType == "image/jpeg" || file.MimeType == "image/png" {
		if decoded, _, err := image.Decode(bytes.NewReader(data)); err == nil {
			if small := shrink(decoded, maxSide); small != nil {
				var buffer bytes.Buffer
				if file.MimeType == "image/png" {
					err = png.Encode(&buffer, small)
				} else {
					err = jpeg.Encode(&buffer, small, &jpeg.Options{Quality: 85})
				}
				if err == nil {
					data = buffer.Bytes()
				}
			}
		}
	}
	name := file.ID + ext
	temp := filepath.Join(dir, "."+name+".part")
	if err := os.WriteFile(temp, data, 0o644); err != nil {
		return "", err
	}
	return name, os.Rename(temp, filepath.Join(dir, name))
}

func load(path string) manifest {
	var current manifest
	if data, err := os.ReadFile(path); err == nil {
		json.Unmarshal(data, &current)
	}
	return current
}

func save(path string, current manifest) error {
	data, err := json.MarshalIndent(current, "", "  ")
	if err != nil {
		return err
	}
	temp := path + ".part"
	if err := os.WriteFile(temp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(temp, path)
}

func syncOnce(key, folder, dir string, maxSide int) error {
	files, err := list(key, folder)
	if err != nil {
		return err
	}
	path := filepath.Join(dir, "manifest.json")
	old := map[string]item{}
	for _, entry := range load(path).Items {
		old[entry.ID] = entry
	}
	var items []item
	keep := map[string]bool{"manifest.json": true}
	for _, file := range files {
		video := strings.HasPrefix(file.MimeType, "video/")
		if !video && !strings.HasPrefix(file.MimeType, "image/") {
			continue
		}
		if file.MimeType == "image/heic" || file.MimeType == "image/heif" {
			log.Printf("skip %s: browsers cannot show HEIC, save it as JPG", file.Name)
			continue
		}
		if size, _ := strconv.ParseInt(file.Size, 10, 64); size > 300<<20 {
			log.Printf("skip %s: bigger than 300 MB", file.Name)
			continue
		}
		version := file.MD5
		if version == "" {
			sum := md5.Sum([]byte(file.CreatedTime + file.Size))
			version = hex.EncodeToString(sum[:])
		}
		entry, known := old[file.ID]
		if !known || entry.MD5 != version {
			name, err := fetch(key, file, dir, maxSide)
			if err != nil {
				log.Print(err)
				if !known {
					continue
				}
			} else {
				log.Printf("synced %s", file.Name)
				entry.File = name
			}
		}
		entry.ID, entry.Caption, entry.Video, entry.Time, entry.MD5 = file.ID, caption(file), video, file.CreatedTime, version
		items = append(items, entry)
		keep[entry.File] = true
	}
	sort.SliceStable(items, func(a, b int) bool { return items[a].Time > items[b].Time })
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if !entry.IsDir() && !keep[entry.Name()] && !strings.HasPrefix(entry.Name(), ".") {
			os.Remove(filepath.Join(dir, entry.Name()))
			log.Printf("removed %s", entry.Name())
		}
	}
	return save(path, manifest{Updated: time.Now().UTC().Format(time.RFC3339), Items: items})
}

func main() {
	key := os.Getenv("DRIVE_API_KEY")
	if key == "" {
		log.Fatal("DRIVE_API_KEY is not set")
	}
	folder := env("DRIVE_FOLDER_ID", "1zOv3RVw1AWEpQEuI_cq4E1uqSc_zF1dJ")
	dir := env("GALLERY_DIR", "/srv/roofnyak-gallery")
	interval, err := time.ParseDuration(env("INTERVAL", "5m"))
	if err != nil {
		log.Fatal("INTERVAL must look like 5m")
	}
	maxSide, err := strconv.Atoi(env("MAX_SIDE", "2000"))
	if err != nil {
		log.Fatal("MAX_SIDE must be a number")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		log.Fatal(err)
	}
	for {
		if err := syncOnce(key, folder, dir, maxSide); err != nil {
			log.Print(err)
		}
		time.Sleep(interval)
	}
}
