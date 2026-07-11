import { fetchApi } from '../utils/aiClient.js';

export const handleChatMessage = async (req, res) => {
  const { message, conversationHistory = [], appContext } = req.body;
  const userId = req.user?.user_id;

  console.log('Chat request received:', { message: message?.substring(0, 50), appContext });

  if (!message?.trim()) {
    return res.status(400).json({ success: false, reply: 'Message is required.' });
  }

  try {
    const reply = await fetchApi({ message, conversationHistory, userId, appContext });
    res.status(200).json({ success: true, reply });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ success: false, reply: 'Sorry, something went wrong. Please try again.' });
  }
};
