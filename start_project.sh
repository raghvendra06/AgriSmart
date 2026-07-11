#!/bin/bash

# Start AgriSmart Project with Chatbot

echo "🚀 Starting AgriSmart Project..."

# Get the project root directory
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Start Chatbot Server
echo "📡 Starting Chatbot Server on port 8081..."
cd "$PROJECT_ROOT/fullstack/agri-smart-react/agent"
./venv/bin/python chatbot_server.py > "$PROJECT_ROOT/chatbot_server.log" 2>&1 &
CHATBOT_PID=$!
echo "✅ Chatbot Server PID: $CHATBOT_PID"

# Wait for chatbot server to start
sleep 3

# Start React Frontend
echo "⚛️  Starting React Frontend on port 5174..."
cd "$PROJECT_ROOT/fullstack/agri-smart-react"
npm run dev > "$PROJECT_ROOT/react_dev.log" 2>&1 &
REACT_PID=$!
echo "✅ React Frontend PID: $REACT_PID"

echo ""
echo "================================"
echo "🎉 AgriSmart is now running!"
echo "================================"
echo ""
echo "📱 Frontend:  http://localhost:5174"
echo "💬 Chatbot API: http://localhost:8081"
echo "📊 API Docs:  http://localhost:8081/docs"
echo ""
echo "To stop all services, run: kill $CHATBOT_PID $REACT_PID"
echo "Or press Ctrl+C here"
echo ""

# Keep script running
wait
