# Adda - Chat-Centric Group Study App

A comprehensive real-time collaborative platform for group study sessions with multiple integrated tools.

## Features

- **Real-time Chat**: Instant messaging with message pinning functionality
- **Collaborative Whiteboard**: Draw and brainstorm together with Fabric.js
- **Watch Together**: Synchronized YouTube video watching
- **Collaborative Notes**: Rich text editor with real-time synchronization
- **File Sharing**: Upload and share documents with preview support
- **Theme Toggle**: Light and dark mode support
- **Responsive Design**: Works on desktop and mobile devices

## Tech Stack

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **Backend**: Node.js, Express.js
- **Real-time Communication**: Socket.io
- **File Upload**: Multer
- **Drawing**: Fabric.js
- **PDF Preview**: PDF.js
- **Icons**: Font Awesome

## Quick Start

### Local Development

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd adda
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```

4. **Open your browser**
   - Navigate to `http://localhost:3000`
   - Create a new room or join with a room code

### Production Deployment

The app is configured for easy deployment on Render.com:

1. **Push to GitHub**
   ```bash
   git add .
   git commit -m "Initial commit"
   git push origin main
   ```

2. **Deploy on Render**
   - Connect your GitHub repository to Render
   - The `render.yaml` file will automatically configure the deployment
   - Your app will be available at your Render URL

## Usage

### Creating/Joining Rooms

1. **Create a Room**: Click "Create New Room" to generate a 6-character room code
2. **Join a Room**: Enter a valid room code and click "Join Room"
3. **Share Room**: Use the "Copy Link" button to share the room with others

### Tools

#### Whiteboard
- **Pen Tool**: Draw with customizable colors and brush sizes
- **Eraser**: Remove drawings
- **Undo/Redo**: Navigate through drawing history
- **Clear All**: Reset the whiteboard for everyone
- **Save**: Download the whiteboard as an image

#### Watch Together
- **Load Video**: Paste a YouTube URL to start watching together
- **Synchronized Playback**: Everyone sees the same video state


#### Notes
- **Rich Text**: Bold, italic, underline formatting
- **Headings**: Multiple heading levels
- **Lists**: Bullet point lists
- **Code Blocks**: Inline code formatting
- **Real-time Sync**: See changes as others type

#### File Sharing
- **Upload**: Drag & drop or click to upload files
- **Supported Formats**: PDF, DOC, DOCX, PPT, PPTX, TXT, images
- **Preview**: View files directly in the browser
- **Download**: Save shared files locally

#### Chat
- **Real-time Messaging**: Instant communication
- **Pin Messages**: Right-click to pin important messages
- **Message History**: Persistent chat history

## Deployment Ready

This app is production-ready and can be easily deployed on Render.com or any Node.js hosting platform. All dependencies are configured and the server is optimized for production use.
