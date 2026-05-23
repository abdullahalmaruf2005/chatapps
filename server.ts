/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware
  app.use(express.json());

  // API router endpoints
  app.post('/api/gemini-chat', async (req, res) => {
    try {
      const { message } = req.body;
      if (!message) {
        return res.status(400).json({ error: 'Message is required' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.json({
          reply: "I'm the Gemini assistant. I can see you are running the app without an active API key yet. Feel free to set one up in Settings > Secrets. In the meantime, you can create phone accounts, set up group chats, and explore the UI!"
        });
      }

      // Safe, lazy initialization of modern GoogleGenAI SDK
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: `You are highly energetic, friendly, and helpful inside this Phone authenticated chat app.
The user is speaking to you. Respond naturally, in 2-3 casual sentences.
User says: "${message}"`,
      });

      return res.json({ reply: response.text });
    } catch (err: any) {
      console.error('Gemini call error:', err);
      return res.status(500).json({ error: 'Error generating AI reply', message: err.message });
    }
  });

  // Setup Vite development middleware or serve static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[Dev Server] Vite middleware plugged in');
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('[Prod Server] Serving built files from', distPath);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server bound and listening at http://0.0.0.0:${PORT}`);
  });
}

startServer();
