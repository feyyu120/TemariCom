export interface SubmitFeedbackRequest {
  text: string;
}

export interface FeedbackResponse {
  id: string;
  user_id?: string;
  text: string;
  created_at: string;
}
