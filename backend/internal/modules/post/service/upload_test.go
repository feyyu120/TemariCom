package service_test

import (
	"context"
	"fmt"
	"testing"

	"TemariCom/internal/config"
	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/modules/post/service"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
	"github.com/joho/godotenv"
)

func TestRealR2Presign(t *testing.T) {
	_ = godotenv.Load("../../../../.env")
	cfg := config.Load()
	if cfg.R2AccountID == "" || cfg.R2AccessKeyID == "" || cfg.R2SecretAccessKey == "" {
		t.Skip("Cloudflare R2 credentials not configured in environment, skipping")
	}
	r2, err := storage.NewR2Client(storage.R2Config{
		AccountID:       cfg.R2AccountID,
		AccessKeyID:     cfg.R2AccessKeyID,
		SecretAccessKey: cfg.R2SecretAccessKey,
		BucketName:      cfg.R2BucketName,
		MediaBaseURL:    cfg.R2PublicDomain,
	})
	if err != nil {
		t.Fatalf("failed to init R2: %v", err)
	}

	repo := newMockPostRepo()
	svc := service.NewPostService(repo, r2)

	testCases := []struct {
		name        string
		req         dto.GenerateUploadURLRequest
		shouldError bool
	}{
		{
			name: "JPEG Photo",
			req: dto.GenerateUploadURLRequest{
				FileName:    "photo_123.jpg",
				ContentType: "image/jpeg",
			},
			shouldError: false,
		},
		{
			name: "PNG Photo",
			req: dto.GenerateUploadURLRequest{
				FileName:    "screenshot.png",
				ContentType: "image/png",
			},
			shouldError: false,
		},
		{
			name: "HEIC Photo from iPhone",
			req: dto.GenerateUploadURLRequest{
				FileName:    "IMG_0001.HEIC",
				ContentType: "image/heic",
			},
			shouldError: false,
		},
		{
			name: "MIME with charset or uppercase",
			req: dto.GenerateUploadURLRequest{
				FileName:    "photo.jpeg",
				ContentType: "image/jpeg; charset=utf-8",
			},
			shouldError: false,
		},
		{
			name: "Zero file size",
			req: dto.GenerateUploadURLRequest{
				FileName:    "file.pdf",
				ContentType: "application/pdf",
			},
			shouldError: false,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			res, err := svc.GenerateUploadURL(context.Background(), uuid.New(), tc.req)
			if tc.shouldError && err == nil {
				t.Errorf("[%s] expected error, got nil", tc.name)
			}
			if !tc.shouldError && err != nil {
				t.Errorf("[%s] unexpected error: %v", tc.name, err)
			}
			if err == nil {
				fmt.Printf("[%s] upload URL: %s, key: %s\n", tc.name, res.UploadURL, res.MediaKey)
			}
		})
	}
}
