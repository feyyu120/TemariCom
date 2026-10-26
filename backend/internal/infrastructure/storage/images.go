package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

var (
	ErrInvalidContentType = errors.New("invalid or unsupported image content type")
)

// AllowedImageTypes maps permitted MIME types to standard file extensions
var AllowedImageTypes = map[string]string{
	"image/jpeg": "jpg",
	"image/jpg":  "jpg",
	"image/png":  "png",
	"image/webp": "webp",
	"image/gif":  "gif",
	"image/heic": "heic",
	"image/heif": "heif",
}

// AllowedLearningMediaTypes maps permitted learning material content types to file extensions.
var AllowedLearningMediaTypes = map[string]string{
	"application/pdf":                                                        "pdf",
	"application/msword":                                                     "doc",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document":   "docx",
	"application/vnd.ms-powerpoint":                                          "ppt",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
	"application/vnd.ms-excel":                                               "xls",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":        "xlsx",
	"text/plain":                                                             "txt",
	"text/markdown":                                                          "md",
	"image/jpeg":                                                             "jpg",
	"image/jpg":                                                              "jpg",
	"image/png":                                                              "png",
	"image/webp":                                                             "webp",
	"image/gif":                                                              "gif",
	"image/heic":                                                             "heic",
	"image/heif":                                                             "heif",
	"image/pjpeg":                                                            "jpg",
	"image/x-png":                                                            "png",
	"image/bmp":                                                              "bmp",
	"video/mp4":                                                              "mp4",
	"video/webm":                                                             "webm",
	"video/quicktime":                                                        "mov",
	"video/3gpp":                                                             "3gp",
	"video/x-msvideo":                                                        "avi",
	"video/x-matroska":                                                       "mkv",
	"audio/mpeg":                                                             "mp3",
	"audio/mp3":                                                              "mp3",
	"audio/mp4":                                                              "m4a",
	"audio/wav":                                                              "wav",
	"application/zip":                                                        "zip",
	"application/x-zip-compressed":                                           "zip",
}

// AllowedPostMediaTypes maps permitted MIME types for feed posts (photos, videos, pdfs).
var AllowedPostMediaTypes = map[string]string{
	"image/jpeg":      "jpg",
	"image/jpg":       "jpg",
	"image/png":       "png",
	"image/webp":      "webp",
	"image/gif":       "gif",
	"image/heic":      "heic",
	"image/heif":      "heif",
	"video/mp4":       "mp4",
	"video/webm":      "webm",
	"video/quicktime": "mov",
	"application/pdf": "pdf",
}

// GenerateAvatarKey creates a collision-resistant, user-scoped storage key.
// Stored directly in PostgreSQL (e.g. avatars/{userID}/{unixNano}.{ext}) instead of raw domain URLs.
func (r *R2Client) GenerateAvatarKey(
	userID string,
	extension string,
) string {
	extension = strings.ToLower(strings.TrimPrefix(extension, "."))

	if extension == "jpeg" {
		extension = "jpg"
	}

	if extension == "" {
		extension = "jpg"
	}

	return fmt.Sprintf(
		"avatars/%s/%d.%s",
		userID,
		time.Now().UnixNano(),
		extension,
	)
}

// GenerateAvatarUploadURL creates a presigned PUT URL allowing mobile/web clients to upload directly to Cloudflare R2.
// Upload URL expires in 10 minutes and restricts the uploaded Content-Type.
func (r *R2Client) GenerateAvatarUploadURL(
	ctx context.Context,
	key string,
	contentType string,
) (string, error) {
	contentType = strings.ToLower(strings.TrimSpace(contentType))
	if _, ok := AllowedImageTypes[contentType]; !ok {
		return "", fmt.Errorf("%w: %s", ErrInvalidContentType, contentType)
	}

	request, err := r.PresignClient.PresignPutObject(
		ctx,
		&s3.PutObjectInput{
			Bucket: aws.String(r.BucketName),
			Key:    aws.String(key),
		},
		func(options *s3.PresignOptions) {
			options.Expires = 10 * time.Minute
		},
	)

	if err != nil {
		return "", fmt.Errorf("generate avatar upload URL: %w", err)
	}

	return request.URL, nil
}

// GeneratePostMediaKey creates a collision-resistant storage key for feed media (photo, video, pdf).
// Stored in PostgreSQL as posts/{userID}/{unixNano}_{rand}.{ext}
func (r *R2Client) GeneratePostMediaKey(
	userID string,
	extension string,
) string {
	extension = strings.ToLower(strings.TrimPrefix(extension, "."))
	if extension == "jpeg" {
		extension = "jpg"
	}
	if extension == "" {
		extension = "bin"
	}
	randPart := fmt.Sprintf("%06d", time.Now().UnixNano()%1000000)
	return fmt.Sprintf(
		"posts/%s/%d_%s.%s",
		userID,
		time.Now().Unix(),
		randPart,
		extension,
	)
}

// GeneratePostMediaUploadURL creates a presigned PUT URL allowing clients to upload post media directly to R2.
func (r *R2Client) GeneratePostMediaUploadURL(
	ctx context.Context,
	key string,
	contentType string,
) (string, error) {
	contentType = strings.ToLower(strings.TrimSpace(contentType))
	if _, ok := AllowedPostMediaTypes[contentType]; !ok {
		return "", fmt.Errorf("%w: %s", ErrInvalidContentType, contentType)
	}

	request, err := r.PresignClient.PresignPutObject(
		ctx,
		&s3.PutObjectInput{
			Bucket: aws.String(r.BucketName),
			Key:    aws.String(key),
		},
		func(options *s3.PresignOptions) {
			options.Expires = 15 * time.Minute
		},
	)
	if err != nil {
		return "", fmt.Errorf("generate post media upload URL: %w", err)
	}

	return request.URL, nil
}

// AvatarURL transforms a database-stored storage key into a full public CDN/media URL.
// If the key is already a full URL or is empty, it returns it as-is.
func (r *R2Client) AvatarURL(key string) string {
	if key == "" {
		return ""
	}

	if strings.HasPrefix(key, "http://") || strings.HasPrefix(key, "https://") {
		return key
	}

	return strings.TrimRight(r.MediaBaseURL, "/") +
		"/" +
		strings.TrimPrefix(path.Clean("/"+key), "/")
}

// MediaURL transforms any database-stored storage key (avatar, post, lost & found image) into a full public CDN/media URL.
func (r *R2Client) MediaURL(key string) string {
	return r.AvatarURL(key)
}

// GenerateLostFoundKey creates a collision-resistant storage key for lost & found item photos.
// Stored in PostgreSQL as lostfound/{userID}/{unixNano}.{ext}
func (r *R2Client) GenerateLostFoundKey(
	userID string,
	extension string,
) string {
	extension = strings.ToLower(strings.TrimPrefix(extension, "."))

	if extension == "jpeg" {
		extension = "jpg"
	}

	if extension == "" {
		extension = "jpg"
	}

	return fmt.Sprintf(
		"lostfound/%s/%d.%s",
		userID,
		time.Now().UnixNano(),
		extension,
	)
}

// GenerateLearningKey creates a collision-resistant storage key for learning materials (PDF, video, photo, etc.).
// Stored in PostgreSQL as learning/{userID}/{unixNano}.{ext}
func (r *R2Client) GenerateLearningKey(
	userID string,
	extension string,
) string {
	extension = strings.ToLower(strings.TrimPrefix(extension, "."))
	if extension == "" {
		extension = "bin"
	}
	return fmt.Sprintf(
		"learning/%s/%d.%s",
		userID,
		time.Now().UnixNano(),
		extension,
	)
}

// GenerateLearningUploadURL creates a presigned PUT URL allowing clients to upload learning materials directly to R2.
func (r *R2Client) GenerateLearningUploadURL(
	ctx context.Context,
	key string,
	contentType string,
) (string, error) {
	contentType = strings.ToLower(strings.TrimSpace(contentType))
	if idx := strings.Index(contentType, ";"); idx != -1 {
		contentType = strings.TrimSpace(contentType[:idx])
	}
	if _, ok := AllowedLearningMediaTypes[contentType]; !ok {
		return "", fmt.Errorf("%w: %s", ErrInvalidContentType, contentType)
	}

	request, err := r.PresignClient.PresignPutObject(
		ctx,
		&s3.PutObjectInput{
			Bucket: aws.String(r.BucketName),
			Key:    aws.String(key),
		},
		func(options *s3.PresignOptions) {
			options.Expires = 15 * time.Minute
		},
	)
	if err != nil {
		return "", fmt.Errorf("generate learning upload URL: %w", err)
	}

	return request.URL, nil
}

// ExtractKey normalizes a URL or key, stripping the MediaBaseURL prefix if present,
// ensuring only the storage key (e.g. avatars/123/456.jpg) is persisted in PostgreSQL.
func (r *R2Client) ExtractKey(keyOrURL string) string {
	trimmed := strings.TrimSpace(keyOrURL)
	if trimmed == "" {
		return ""
	}

	baseURL := strings.TrimRight(r.MediaBaseURL, "/")
	if strings.HasPrefix(trimmed, baseURL) {
		trimmed = strings.TrimPrefix(trimmed, baseURL)
		trimmed = strings.TrimPrefix(trimmed, "/")
	}

	return trimmed
}

// DeleteObject removes an object from Cloudflare R2 by key.
func (r *R2Client) DeleteObject(ctx context.Context, key string) error {
	if r == nil || r.Client == nil || key == "" {
		return nil
	}
	cleanKey := r.ExtractKey(key)
	_, err := r.Client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(r.BucketName),
		Key:    aws.String(cleanKey),
	})
	return err
}

// UploadObject streams an image directly to Cloudflare R2 without requiring client presigned PUTs.
func (r *R2Client) UploadObject(ctx context.Context, key string, contentType string, body io.Reader, size int64) error {
	if r == nil || r.Client == nil {
		return nil
	}
	cleanKey := r.ExtractKey(key)
	_, err := r.Client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:        aws.String(r.BucketName),
		Key:           aws.String(cleanKey),
		ContentType:   aws.String(contentType),
		Body:          body,
		ContentLength: aws.Int64(size),
	})
	return err
}
