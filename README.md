# Chrome Extension - Image Upload Bot

This is a Chrome browser extension version of the Image Upload Bot for hailuoai.video and hailuo.toolsclick.cloud.

## Supported Pages

- `https://hailuoai.video/create/image-to-video`
- `https://hailuo.toolsclick.cloud/create/index.php`

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `extension` folder
5. The extension icon will appear in your toolbar

## Usage

1. Navigate to one of the supported pages (see above)
2. Click the extension icon in your toolbar
3. In the popup:
   - Enter your prompt for video generation
   - Click "Start Upload"
   - A file picker will open - select your folder containing images
4. The bot will automatically:
   - Fill the prompt for each image
   - Upload each image to the website
   - Click the start button (with "25" text or similar)
   - Wait 5 minutes between uploads
   - Refresh the page for the next image
   - Repeat until all images are processed

## Features

- ✅ Works directly in Chrome browser
- ✅ No Node.js required
- ✅ Auto-detects upload fields
- ✅ Real-time status updates
- ✅ Start/Stop controls

## Limitations

Due to browser security restrictions, the extension uses Chrome's file picker API which allows folder selection. The files are accessible through the FileList API.

## Files

- `manifest.json` - Extension configuration
- `popup.html` - Extension popup UI
- `popup.css` - Popup styles
- `popup.js` - Popup logic
- `content.js` - Script that runs on target webpage
- `background.js` - Background service worker
- `icons/` - Extension icons (add your own icons here)

