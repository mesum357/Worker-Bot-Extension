// Background service worker for Chrome extension
chrome.runtime.onInstalled.addListener(() => {
    console.log('Upload Bot Extension installed');
});

// Handle messages between popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'statusUpdate') {
        // Relay status updates to popup if open
        // This is handled by popup.js directly
    }
    return true;
});

