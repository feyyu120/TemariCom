import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: 200 }, // Ramp up to 200 users over 10 seconds
    { duration: '30s', target: 200 }, // Hold steady at 200 users for 30 seconds
    { duration: '10s', target: 0 },   // Ramp down over 10 seconds
  ],
  thresholds: {
    'http_req_duration': ['p(95)<300'], // Goal: 95% of requests under 300ms
    'http_req_failed': ['rate<0.01'],    // Goal: error rate under 1%
  }
};

export default function () {
  const base_url = 'http://localhost:3000';
  const uniqueEmail = `stress_user_${__VU}_${Date.now()}@example.com`;
  const headers = { 'Content-Type': 'application/json' };

  // --- STEP 1: REGISTER (Requests OTP, hashes and stores in DB) ---
  const registerPayload = JSON.stringify({ email: uniqueEmail });
  const regRes = http.post(`${base_url}/api/v1/auth/register`, registerPayload, { headers });

  check(regRes, {
    'register status is 200 or 201': (r) => r.status === 200 || r.status === 201,
  });

  // Brief pacing sleep between register and verify
  sleep(0.2);

  // --- STEP 2: VERIFY THE OTP CODE ---
  // During load testing, backend uses fixed test code '123456' (without sending emails)
  const verifyPayload = JSON.stringify({
    identifier: uniqueEmail,
    code: '123456',
    purpose: 'registration'
  });
  const verifyRes = http.post(`${base_url}/api/v1/auth/verify-otp`, verifyPayload, { headers });

  check(verifyRes, {
    'verify status is 200': (r) => r.status === 200,
    'successfully authenticated/registered': (r) => r.status === 200 && r.body.includes('"success":true'),
  });

  // Final pacing think-time before this VU starts over with a new fake user
  sleep(1);
}
