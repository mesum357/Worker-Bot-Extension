// Popup script for Chrome extension
const promptInput = document.getElementById('prompt-input');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const alertDiv = document.getElementById('alert');

// Status elements
const statusField = document.getElementById('status-field');
const statusImages = document.getElementById('status-images');
const statusCurrent = document.getElementById('status-current');
const statusProgress = document.getElementById('status-progress');
const statusAction = document.getElementById('status-action');
const statusIndicator = document.getElementById('status-indicator');

// Error elements
const errorBox = document.getElementById('error-box');
const errorList = document.getElementById('error-list');
const debugInfo = document.getElementById('debug-info');
const debugText = document.getElementById('debug-text');
const retryConnectionBtn = document.getElementById('retry-connection-btn');

let isRunning = false;
let errors = [];
let debugMessages = [];

function showAlert(message, type = 'success') {
    alertDiv.textContent = message;
    alertDiv.className = `alert ${type} show`;
    setTimeout(() => {
        alertDiv.classList.remove('show');
    }, 5000);
}

// Add error to error list
function addError(errorType, message, details = '') {
    const error = {
        time: new Date().toLocaleTimeString(),
        type: errorType,
        message: message,
        details: details
    };
    
    errors.push(error);
    
    // Keep only last 10 errors
    if (errors.length > 10) {
        errors.shift();
    }
    
    updateErrorDisplay();
}

// Update error display
function updateErrorDisplay() {
    if (errors.length === 0) {
        errorBox.style.display = 'none';
        return;
    }
    
    errorBox.style.display = 'block';
    errorList.innerHTML = '';
    
    // Show most recent errors first
    errors.slice().reverse().forEach(error => {
        const errorItem = document.createElement('div');
        errorItem.className = 'error-item';
        
        errorItem.innerHTML = `
            <div class="error-time">${error.time}</div>
            <div class="error-message"><strong>${error.type}:</strong> ${error.message}</div>
            ${error.details ? `<div class="error-details">${error.details}</div>` : ''}
        `;
        
        errorList.appendChild(errorItem);
    });
}

// Add debug message
function addDebugMessage(message) {
    debugMessages.push(`[${new Date().toLocaleTimeString()}] ${message}`);
    
    // Keep only last 20 debug messages
    if (debugMessages.length > 20) {
        debugMessages.shift();
    }
    
    updateDebugDisplay();
}

// Update debug display
function updateDebugDisplay() {
    if (debugMessages.length === 0) {
        debugInfo.style.display = 'none';
        return;
    }
    
    debugInfo.style.display = 'block';
    debugText.textContent = debugMessages.slice(-10).join('\n'); // Show last 10
}

// Clear errors
function clearErrors() {
    errors = [];
    updateErrorDisplay();
}

// Clear debug messages
function clearDebug() {
    debugMessages = [];
    updateDebugDisplay();
}

// Check if we're on the target page (with retry logic)
async function checkPage(retryCount = 0, showErrors = true) {
    const maxRetries = 3;
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        if (!tab || !tab.url) {
            statusIndicator.textContent = '⚠️ No active tab found';
            statusField.textContent = '❌ No Tab';
            statusField.className = 'status-value error';
            if (showErrors) {
                addError('Tab Error', 'No active tab found', 'Please ensure you have a tab open');
            }
            return false;
        }
        
        // Check if we're on a supported page
        const isHailuoaiVideo = tab.url.includes('hailuoai.video/create/image-to-video');
        const isHailuoTools = tab.url.includes('hailuo.toolsclick.cloud/create/index.php');
        
        if (!isHailuoaiVideo && !isHailuoTools) {
            statusIndicator.textContent = '⚠️ Please navigate to a supported page';
            statusField.textContent = '❌ Wrong Page';
            statusField.className = 'status-value error';
            return false;
        }

        // Check if page is still loading
        try {
            const tabStatus = await chrome.tabs.get(tab.id);
            if (tabStatus.status === 'loading') {
                statusIndicator.textContent = '⏳ Page is still loading...';
                statusField.textContent = '⏳ Loading';
                statusField.className = 'status-value warning';
                if (retryCount < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                    return checkPage(retryCount + 1, showErrors);
                }
                return false;
            }
        } catch (e) {
            // Ignore tab status check errors
        }

        // Wait for content script to initialize (exponential backoff)
        const waitTime = Math.min(200 * Math.pow(2, retryCount), 1000);
        await new Promise(resolve => setTimeout(resolve, waitTime));

        // Check if upload field exists with timeout
        let results = null;
        try {
            results = await Promise.race([
                chrome.tabs.sendMessage(tab.id, { action: 'checkUploadField' }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 3000))
            ]);
        } catch (msgError) {
            const errorMsg = msgError.message || '';
            
            // If connection error, try manual injection
            if (errorMsg.includes('Could not establish connection') || 
                errorMsg.includes('Receiving end does not exist')) {
                
                console.log(`Content script not responding (attempt ${retryCount + 1}/${maxRetries}), trying manual injection...`);
                
                // Retry with exponential backoff if we haven't hit max retries
                if (retryCount < maxRetries) {
                    statusIndicator.textContent = `⏳ Connecting... (${retryCount + 1}/${maxRetries})`;
                    statusField.textContent = '⏳ Connecting';
                    statusField.className = 'status-value warning';
                    
                    try {
                        // Try to inject the content script manually
                        await chrome.scripting.executeScript({
                            target: { tabId: tab.id },
                            files: ['content.js']
                        });
                        
                        // Wait a bit longer after injection
                        await new Promise(resolve => setTimeout(resolve, 500));
                        
                        // Retry the check
                        return checkPage(retryCount + 1, showErrors);
                    } catch (injectError) {
                        console.log('Manual injection failed, retrying...', injectError);
                        if (retryCount < maxRetries - 1) {
                            await new Promise(resolve => setTimeout(resolve, 500));
                            return checkPage(retryCount + 1, showErrors);
                        }
                    }
                }
                
                // If we've exhausted retries, show error
                statusIndicator.textContent = '⚠️ Cannot connect - click Retry or refresh page';
                statusField.textContent = '⏳ Disconnected';
                statusField.className = 'status-value warning'; // Changed to warning, not error
                
                // Show retry button
                if (retryConnectionBtn) {
                    retryConnectionBtn.style.display = 'block';
                }
                
                if (showErrors && retryCount >= maxRetries - 1) {
                    // Only show error on last retry to avoid spam
                    addError('Connection Error', 'Cannot connect to content script', 
                        'The content script is not loaded yet. Try:\n' +
                        '1. Waiting a few seconds and clicking "Retry Connection"\n' +
                        '2. Refreshing the page\n' +
                        '3. Reopening the extension\n\n' +
                        `Current URL: ${tab.url}\n` +
                        `Retry attempt: ${retryCount + 1}/${maxRetries}`);
                }
                return false;
            }
            
            // For timeout errors
            if (errorMsg === 'Timeout') {
                if (retryCount < maxRetries) {
                    return checkPage(retryCount + 1, showErrors);
                }
                statusIndicator.textContent = '⏳ No response - try refreshing';
                statusField.textContent = '⏳ Timeout';
                statusField.className = 'status-value warning';
                if (showErrors) {
                    addError('Timeout Error', 'No response from content script', 
                        'The content script did not respond within 3 seconds. Try refreshing the page.');
                }
                return false;
            }
            
            // Other errors
            throw msgError;
        }
        
        // Process results
        if (!results) {
            if (retryCount < maxRetries) {
                return checkPage(retryCount + 1, showErrors);
            }
            statusIndicator.textContent = '⏳ No response received';
            statusField.textContent = '⏳ No Response';
            statusField.className = 'status-value warning';
            return false;
        }
        
        // Hide retry button on successful connection
        if (retryConnectionBtn) {
            retryConnectionBtn.style.display = 'none';
        }
        
        if (results.detected) {
            statusIndicator.textContent = '✅ Upload field detected';
            statusField.textContent = '✅ Detected';
            statusField.className = 'status-value success';
            return true;
        } else {
            statusIndicator.textContent = '⏳ Upload field not found yet';
            statusField.textContent = '⏳ Not Found';
            statusField.className = 'status-value warning';
            return false;
        }
    } catch (error) {
        console.error('Error checking page:', error);
        const errorMsg = error.message || 'Unknown error';
        
        // Only show error if it's not a connection/timeout error (those are handled above)
        if (!errorMsg.includes('Could not establish connection') && 
            !errorMsg.includes('Receiving end does not exist') &&
            !errorMsg.includes('Timeout') &&
            showErrors) {
            statusIndicator.textContent = '⚠️ Error: ' + errorMsg.substring(0, 40);
            statusField.textContent = '❌ Error';
            statusField.className = 'status-value error';
            addError('Page Check Error', errorMsg, error.toString());
        }
        return false;
    }
}

// Load saved state
async function loadState() {
    try {
        const result = await chrome.storage.local.get(['prompt', 'isRunning']);
        if (result.prompt) {
            promptInput.value = result.prompt;
        }
        if (result.isRunning) {
            isRunning = true;
            startBtn.disabled = true;
            stopBtn.disabled = false;
        }
    } catch (error) {
        console.error('Error loading state:', error);
    }
}

// Save state
async function saveState() {
    try {
        await chrome.storage.local.set({
            prompt: promptInput.value,
            isRunning: isRunning
        });
    } catch (error) {
        console.error('Error saving state:', error);
    }
}

// Prompt input handler
promptInput.addEventListener('input', () => {
    saveState();
});

// Start upload
startBtn.addEventListener('click', async () => {
    if (!promptInput.value.trim()) {
        showAlert('Please enter a prompt', 'error');
        addError('Validation Error', 'Prompt is required', 'Please enter a prompt in the text area');
        return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) {
        showAlert('No active tab found', 'error');
        addError('Tab Error', 'No active tab found', 'Please ensure you have a tab open');
        return;
    }

    // Check if we're on a supported page
    const isHailuoaiVideo = tab.url.includes('hailuoai.video/create/image-to-video');
    const isHailuoTools = tab.url.includes('hailuo.toolsclick.cloud/create/index.php');
    
    if (!isHailuoaiVideo && !isHailuoTools) {
        showAlert('Please navigate to a supported page first', 'error');
        addError('Page Error', 'Wrong page', `Current URL: ${tab.url}\nSupported URLs:\n- https://hailuoai.video/create/image-to-video\n- https://hailuo.toolsclick.cloud/create/index.php`);
        return;
    }

    try {
        // Clear previous errors
        clearErrors();
        
        // Store prompt
        await chrome.storage.local.set({
            prompt: promptInput.value.trim()
        });
        
        addDebugMessage('Sending startUpload message to content script...');
        
        // Send start command to content script
        // Content script will trigger file input to let user select files
        const response = await chrome.tabs.sendMessage(tab.id, {
            action: 'startUpload',
            prompt: promptInput.value.trim()
        });

        if (response && !response.success) {
            throw new Error(response.error || 'Failed to start upload');
        }

        isRunning = true;
        startBtn.disabled = true;
        stopBtn.disabled = false;
        saveState();
        showAlert('File picker will open - select your images folder', 'info');
        statusAction.textContent = 'Waiting for file selection...';
        statusAction.className = 'status-value info';
        addDebugMessage('Start upload command sent successfully');
    } catch (error) {
        console.error('Error starting upload:', error);
        const errorMsg = error.message || 'Unknown error occurred';
        
        showAlert(`Error: ${errorMsg}`, 'error');
        addError(
            'Start Upload Error',
            errorMsg,
            `Full error: ${error.toString()}\nStack: ${error.stack || 'No stack trace'}`
        );
        
        statusAction.textContent = `❌ Error: ${errorMsg}`;
        statusAction.className = 'status-value error';
        
        // Check if it's a connection error
        if (errorMsg.includes('Could not establish connection') || 
            errorMsg.includes('Receiving end does not exist')) {
            addError(
                'Connection Error',
                'Cannot connect to content script',
                'Try refreshing the page and reopening the extension'
            );
        }
        
        isRunning = false;
        startBtn.disabled = false;
        stopBtn.disabled = true;
    }
});

// Stop upload
stopBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab || !tab.id) {
        showAlert('No active tab found', 'error');
        addError('Tab Error', 'Cannot stop upload', 'No active tab found');
        return;
    }
    
    try {
        addDebugMessage('Sending stopUpload message...');
        await chrome.tabs.sendMessage(tab.id, { action: 'stopUpload' });
        
        isRunning = false;
        startBtn.disabled = false;
        stopBtn.disabled = true;
        saveState();
        showAlert('Upload stopped', 'success');
        statusAction.textContent = 'Upload stopped';
        statusAction.className = 'status-value';
        addDebugMessage('Upload stopped successfully');
    } catch (error) {
        console.error('Error stopping upload:', error);
        const errorMsg = error.message || 'Unknown error';
        addError('Stop Upload Error', errorMsg, error.toString());
        showAlert(`Error stopping upload: ${errorMsg}`, 'error');
    }
});

// Listen for status updates and errors from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'statusUpdate') {
        statusCurrent.textContent = message.currentImage || '-';
        statusProgress.textContent = message.progress || '-';
        
        // Update last action with color coding
        const lastAction = message.lastAction || 'Ready';
        statusAction.textContent = lastAction;
        
        // Color code based on status
        if (lastAction.includes('❌') || lastAction.includes('Failed') || lastAction.includes('Error')) {
            statusAction.className = 'status-value error';
        } else if (lastAction.includes('✅') || lastAction.includes('completed')) {
            statusAction.className = 'status-value success';
        } else if (lastAction.includes('⚠️') || lastAction.includes('Warning')) {
            statusAction.className = 'status-value warning';
        } else {
            statusAction.className = 'status-value';
        }
        
        if (message.imageCount) {
            statusImages.textContent = message.imageCount;
        }
        
        if (message.isRunning !== undefined) {
            isRunning = message.isRunning;
            startBtn.disabled = isRunning;
            stopBtn.disabled = !isRunning;
        }
        
        // Add debug message
        if (lastAction !== 'Ready') {
            addDebugMessage(lastAction);
        }
    }
    
    if (message.action === 'error') {
        addError(
            message.errorType || 'Error',
            message.errorMessage || 'Unknown error',
            message.errorDetails || ''
        );
        
        // Show alert
        showAlert(message.errorMessage || 'An error occurred', 'error');
        
        // Update status
        statusAction.textContent = `❌ ${message.errorMessage}`;
        statusAction.className = 'status-value error';
    }
    
    if (message.action === 'debug') {
        addDebugMessage(message.message || '');
    }
    
    return true;
});

// Initialize status display
function updateInitialStatus() {
    statusIndicator.textContent = '🔍 Checking status...';
    statusField.textContent = 'Checking...';
    statusField.className = 'status-value';
}

// Clear errors button
const clearErrorsBtn = document.getElementById('clear-errors-btn');
if (clearErrorsBtn) {
    clearErrorsBtn.addEventListener('click', () => {
        clearErrors();
        showAlert('Errors cleared', 'success');
    });
}

// Clear debug button
const clearDebugBtn = document.getElementById('clear-debug-btn');
if (clearDebugBtn) {
    clearDebugBtn.addEventListener('click', () => {
        clearDebug();
        showAlert('Debug messages cleared', 'success');
    });
}

// Retry connection button
if (retryConnectionBtn) {
    retryConnectionBtn.addEventListener('click', async () => {
        retryConnectionBtn.disabled = true;
        retryConnectionBtn.textContent = 'Retrying...';
        statusIndicator.textContent = '🔄 Retrying connection...';
        statusField.textContent = '⏳ Retrying';
        statusField.className = 'status-value warning';
        
        addDebugMessage('Manual retry connection initiated');
        
        try {
            const success = await checkPage(0, false); // Don't show errors during retry
            
            if (success) {
                showAlert('Connection successful!', 'success');
                addDebugMessage('Connection retry successful');
            } else {
                showAlert('Still cannot connect. Try refreshing the page.', 'warning');
                addDebugMessage('Connection retry failed');
            }
        } catch (error) {
            console.error('Retry error:', error);
            showAlert('Retry failed. Please refresh the page.', 'error');
        } finally {
            retryConnectionBtn.disabled = false;
            retryConnectionBtn.textContent = 'Retry Connection';
        }
    });
}

// Initialize with error handling
(async () => {
    try {
        updateInitialStatus();
        await loadState();
        
        // Update start button based on prompt
        startBtn.disabled = !promptInput.value.trim();
        promptInput.addEventListener('input', () => {
            startBtn.disabled = !promptInput.value.trim() || isRunning;
        });
        
        // Check page status (with timeout to prevent hanging)
        // Don't show errors on initial check - just log them
        const checkPromise = checkPage(0, false);
        const timeoutPromise = new Promise((resolve) => {
            setTimeout(() => {
                if (statusField.textContent === 'Checking...') {
                    statusIndicator.textContent = '⏳ Status check taking longer than expected';
                    statusField.textContent = '⏳ Slow Response';
                    statusField.className = 'status-value warning';
                    if (retryConnectionBtn) {
                        retryConnectionBtn.style.display = 'block';
                    }
                }
                resolve();
            }, 8000); // Increased timeout
        });
        
        await Promise.race([checkPromise, timeoutPromise]);
        
        // Refresh page status every 5 seconds (don't show errors to avoid spam)
        setInterval(async () => {
            try {
                await checkPage(0, false); // Don't show errors during periodic checks
            } catch (error) {
                // Ignore interval errors - don't spam console
                console.log('Status check:', error.message);
            }
        }, 5000);
    } catch (error) {
        console.error('Initialization error:', error);
        statusIndicator.textContent = '⚠️ Initialization error';
        statusField.textContent = '❌ Error';
        statusField.className = 'status-value error';
    }
})();

