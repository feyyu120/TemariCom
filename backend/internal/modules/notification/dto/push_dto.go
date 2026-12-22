package dto

// RegisterPushTokenRequest binds client push token registration payloads.
type RegisterPushTokenRequest struct {
	Token    string  `json:"token"`
	Platform string  `json:"platform"`
	DeviceID *string `json:"device_id,omitempty"`
}

// UnregisterPushTokenRequest binds client push token removal payloads.
type UnregisterPushTokenRequest struct {
	Token string `json:"token"`
}
