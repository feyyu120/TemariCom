import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { FeedbackResponse, SubmitFeedbackRequest } from '@/features/feedback/types';

export const feedbackService = {
  /**
   * Submits app feedback to POST /api/v1/feedback.
   * Sends only the single `text` field accepted by the backend contract.
   */
  async submitFeedback(
    payload: SubmitFeedbackRequest,
    options?: { signal?: AbortSignal }
  ): Promise<FeedbackResponse> {
    const trimmed = payload.text.trim();
    const res = await apiClient.post<FeedbackResponse>(
      ENDPOINTS.FEEDBACK.SUBMIT,
      { text: trimmed },
      {
        requiresAuth: true,
        signal: options?.signal,
      }
    );
    return res.data;
  },
};
