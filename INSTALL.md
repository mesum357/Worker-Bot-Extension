# Installation Instructions

## Step 1: Prepare the Extension

1. Make sure all files are in the `extension` folder:
   - manifest.json
   - popup.html
   - popup.css
   - popup.js
   - content.js
   - background.js
   - icons/ (directory with icon files)

## Step 2: Create Icons (Optional but Recommended)

You need to add icon files to the `extension/icons/` folder:
- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)
- `icon128.png` (128x128 pixels)

You can:
- Use an online icon generator
- Create simple colored squares with text
- Use any image editing tool

If you don't add icons, Chrome will use a default icon.

## Step 3: Load the Extension in Chrome

1. Open Google Chrome
2. Navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in the top-right corner)
4. Click "Load unpacked" button
5. Select the `extension` folder (not the parent folder)
6. The extension should now appear in your extensions list

## Step 4: Pin the Extension (Optional)

1. Click the puzzle piece icon (Extensions) in Chrome toolbar
2. Find "Image Upload Bot for HailuoAI"
3. Click the pin icon to keep it visible in your toolbar

## Step 5: Use the Extension

1. Navigate to one of the supported pages:
   - `https://hailuoai.video/create/image-to-video`
   - `https://hailuo.toolsclick.cloud/create/index.php`
2. Click the extension icon in your toolbar
3. Follow the instructions in the popup

## Troubleshooting

**Extension not loading?**
- Make sure you selected the `extension` folder (not the parent)
- Check the browser console for errors (chrome://extensions/ → click "Errors" button)

**Icons not showing?**
- Create the icon files as described above
- Reload the extension after adding icons

**Extension not working on the page?**
- Make sure you're on one of the supported URLs:
  - `https://hailuoai.video/create/image-to-video`
  - `https://hailuo.toolsclick.cloud/create/index.php`
- Check the browser console (F12) for any errors
- Reload the page after installing the extension

