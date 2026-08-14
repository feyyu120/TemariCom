export type AuthUser = {
  id: string;
  email: string;
};

export type LoginPayload = {
  email: string;
  password: string;
};