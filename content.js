// Content script - runs on hailuoai.video pages
// Prevent duplicate injection
if (window.uploadBotInitialized) {
    console.warn('⚠️ Upload Bot content script already initialized, skipping...');
    // Return early or just update the existing state
} else {
    window.uploadBotInitialized = true;
}

// Use window object to persist across injections, or initialize if not exists
if (!window.uploadBotState) {
    window.uploadBotState = {
        isRunning: false,
        currentIndex: 0,
        files: [],
        prompt: '',
        shouldStop: false
    };
}

const uploadState = window.uploadBotState;

// Detect which page we're on
function detectPageType() {
    const url = window.location.href;
    console.log(`🔍 Detecting page type from URL: ${url}`);
    
    if (url.includes('hailuoai.video/create/image-to-video')) {
        console.log('✅ Detected page type: hailuoai_video');
        return 'hailuoai_video';
    } else if (url.includes('hailuo.toolsclick.cloud/create/index.php')) {
        console.log('✅ Detected page type: hailuo_tools');
        return 'hailuo_tools';
    }
    
    console.log('⚠️ Unknown page type');
    return 'unknown';
}

// Check for upload field
function checkUploadField() {
    const fileInputs = document.querySelectorAll('input[type="file"]');
    return fileInputs.length > 0;
}

// Fill prompt field
async function fillPrompt(promptText) {
    try {
        const pageType = detectPageType();
        console.log(`🔍 Looking for prompt field on ${pageType}...`);
        
        let promptArea = null;
        
        // Try page-specific selectors first
        if (pageType === 'hailuoai_video') {
            // Original hailuoai.video selectors
            promptArea = document.querySelector('#video-create-textarea');
            if (!promptArea) {
                promptArea = document.querySelector('[id*="video-create-textarea"]');
            }
            if (!promptArea) {
                promptArea = document.querySelector('[id*="video-create"][role="textbox"]');
            }
        } else if (pageType === 'hailuo_tools') {
            // Try common selectors for hailuo.toolsclick.cloud
            // Try by ID first (common patterns)
            promptArea = document.querySelector('#prompt');
            if (!promptArea) {
                promptArea = document.querySelector('#video-create-textarea');
            }
            if (!promptArea) {
                promptArea = document.querySelector('textarea[id*="prompt"]');
            }
            if (!promptArea) {
                promptArea = document.querySelector('textarea[id*="textarea"]');
            }
            if (!promptArea) {
                promptArea = document.querySelector('textarea[placeholder*="prompt" i]');
            }
            if (!promptArea) {
                promptArea = document.querySelector('textarea[placeholder*="enhance" i]');
            }
        }
        
        // Try universal selectors (works for both pages)
        if (!promptArea) {
            console.log('⚠️ Page-specific selector not found, trying universal selectors...');
            promptArea = document.querySelector('[role="textbox"][contenteditable="true"]');
        }
        
        if (!promptArea) {
            // Try regular textarea elements
            const textareas = document.querySelectorAll('textarea');
            for (const ta of textareas) {
                // Prefer visible textareas
                if (ta.offsetParent !== null && ta.offsetWidth > 0 && ta.offsetHeight > 0) {
                    // Skip very small textareas (likely not the prompt field)
                    if (ta.offsetHeight > 50) {
                        promptArea = ta;
                        console.log('✅ Found textarea by size/visibility:', ta.id || ta.className);
                        break;
                    }
                }
            }
        }

        if (!promptArea) {
            console.error('❌ Prompt area not found');
            // Log available elements for debugging
            const alternatives = document.querySelectorAll('[role="textbox"], [contenteditable="true"], textarea, [id*="prompt"], [id*="textarea"]');
            console.log(`Found ${alternatives.length} alternative text areas:`, Array.from(alternatives).map(el => ({
                id: el.id,
                className: el.className,
                tag: el.tagName,
                visible: el.offsetParent !== null
            })));
            return false;
        }

        console.log('✅ Found prompt area:', promptArea);

        // Focus first
        promptArea.focus();
        await sleep(100);

        // Clear existing content - try multiple methods
        try {
            // Method 1: Clear using selection
            const range = document.createRange();
            range.selectNodeContents(promptArea);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            selection.deleteContents();
        } catch (e) {
            console.log('⚠️ Could not clear via selection, trying innerHTML...');
        }

        // Set the text content
        if (promptArea.textContent !== undefined) {
            promptArea.textContent = promptText;
        }
        
        // Also set innerHTML for Slate editor format
        const lines = promptText.split('\n');
        const formattedHTML = lines.map(line => 
            `<p data-slate-node="element"><span data-slate-node="text"><span class="pl-[0.1px]" data-slate-leaf="true">${line}</span></span></p>`
        ).join('');
        
        promptArea.innerHTML = formattedHTML;

        // Trigger various events to notify the editor
        promptArea.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        promptArea.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        
        // Simulate typing events
        const inputEvent = new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'insertText',
            data: promptText
        });
        promptArea.dispatchEvent(inputEvent);
        
        promptArea.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ' ' }));
        promptArea.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ' ' }));
        
        // Force a blur and refocus to trigger any validation
        promptArea.blur();
        await sleep(50);
        promptArea.focus();
        
        console.log('✅ Prompt filled and events triggered');
        return true;
    } catch (error) {
        console.error('❌ Error filling prompt:', error);
        return false;
    }
}

// Get queue number from the page
function getQueueNumber() {
    try {
        // Find the queue container - look for the div with classes containing "border-hl_white_08" and "bg-hl_bg_03"
        const queueContainers = document.querySelectorAll('div.border-hl_white_08.bg-hl_bg_03');
        
        // Also try alternative selectors
        let queueContainer = null;
        for (const container of queueContainers) {
            // Check if it contains the queue-related elements
            const hasQueueElements = container.querySelector('div[class*="content-center"][class*="text-center"]');
            if (hasQueueElements) {
                queueContainer = container;
                break;
            }
        }
        
        if (!queueContainer) {
            // Try finding by the SVG icons (the queue and finished icons)
            const allDivs = document.querySelectorAll('div');
            for (const div of allDivs) {
                const hasQueueSVG = div.querySelector('svg path[d*="M3.90283 3.09283"]');
                if (hasQueueSVG) {
                    queueContainer = div;
                    break;
                }
            }
        }
        
        if (!queueContainer) {
            console.log('⚠️ Queue container not found');
            return null;
        }
        
        // Priority 1: Look for divs with specific structure and spinning animation (active queue)
        const queueDivs = queueContainer.querySelectorAll('div[class*="h-[26px]"][class*="w-[26px]"]');
        for (const queueDiv of queueDivs) {
            const numberDiv = queueDiv.querySelector('div.text-center');
            if (numberDiv) {
                const text = numberDiv.textContent.trim();
                const num = parseInt(text, 10);
                if (!isNaN(num)) {
                    // Check if this div has a spinning animation (active queue)
                    const hasSpinner = queueDiv.querySelector('span[class*="animate-spin"]');
                    if (hasSpinner) {
                        console.log(`✅ Found active queue number (with spinner): ${num}`);
                        return num;
                    }
                }
            }
        }
        
        // Priority 2: Find any number div in the queue container (fallback)
        // Look for div with classes: "text-hl_text_00 relative h-full w-full content-center text-center text-[13px] font-medium"
        const numberDivs = queueContainer.querySelectorAll('div.text-center[class*="font-medium"]');
        
        // Try to find the first number (usually the active queue is first)
        for (const div of numberDivs) {
            const text = div.textContent.trim();
            const num = parseInt(text, 10);
            if (!isNaN(num) && num >= 0 && num <= 10) { // Queue numbers are 0-10
                console.log(`✅ Found queue number (fallback): ${num}`);
                return num;
            }
        }
        
        console.log('⚠️ Queue number not found in container');
        return null;
    } catch (error) {
        console.error('❌ Error getting queue number:', error);
        return null;
    }
}

// Wait for queue to be less than 10
async function waitForQueueAvailable() {
    console.log('🔍 Checking queue status...');
    
    let checkCount = 0;
    const maxChecks = 300; // Max 5 minutes of checking (300 checks * 1 second)
    
    while (checkCount < maxChecks) {
        if (uploadState.shouldStop) {
            console.log('⏹️ Upload stopped while waiting for queue');
            return false;
        }
        
        const queueNumber = getQueueNumber();
        
        if (queueNumber === null) {
            // If we can't find the queue, assume it's OK and continue
            console.log('⚠️ Queue number not found - assuming queue is available');
            return true;
        }
        
        console.log(`📊 Current queue: ${queueNumber}`);
        
        if (queueNumber < 10) {
            console.log(`✅ Queue is available (${queueNumber} < 10)`);
            return true;
        }
        
        // Queue is full (>= 10), wait and check again
        console.log(`⏳ Queue is full (${queueNumber} >= 10), waiting...`);
        sendStatusUpdate({
            lastAction: `Queue is full (${queueNumber}/10). Waiting for queue to clear...`,
            isRunning: true
        });
        
        await sleep(1000); // Check every second
        checkCount++;
        
        // Update status every 10 seconds
        if (checkCount % 10 === 0) {
            sendStatusUpdate({
                lastAction: `Queue still full (${queueNumber}/10). Waiting... (${checkCount}s elapsed)`,
                isRunning: true
            });
        }
    }
    
    console.log('⏰ Timeout waiting for queue to clear');
    sendError(
        'Queue Timeout',
        'Queue remained full for too long',
        'The queue has been at 10 for over 5 minutes. Please check the website manually.'
    );
    return false;
}

// Click delete button to remove previous image
async function clickDeleteButton() {
    try {
        console.log('🔍 Looking for delete button to remove previous image...');
        
        // Find the delete button - look for span with class containing "deleteIcon"
        const deleteButtons = document.querySelectorAll('span[class*="deleteIcon"]');
        
        // Also try to find by the SVG path (the delete icon)
        let deleteButton = null;
        
        // First try: Find span with deleteIcon class
        for (const btn of deleteButtons) {
            const isVisible = btn.offsetParent !== null;
            if (isVisible) {
                console.log('✅ Found delete button by class:', btn);
                deleteButton = btn;
                break;
            }
        }
        
        // Second try: Find by SVG path content (delete icon pattern)
        if (!deleteButton) {
            const allSpans = document.querySelectorAll('span');
            for (const span of allSpans) {
                const svg = span.querySelector('svg path[d*="M14.1026 3.59082"]');
                if (svg && span.offsetParent !== null) {
                    console.log('✅ Found delete button by SVG content:', span);
                    deleteButton = span;
                    break;
                }
            }
        }
        
        if (!deleteButton) {
            console.log('⚠️ Delete button not found - this might be the first image or button not yet visible');
            return false; // Not an error, just means there's nothing to delete
        }
        
        // Scroll into view
        deleteButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(300);
        
        // Try to click
        try {
            console.log('🖱️ Clicking delete button...');
            deleteButton.click();
            console.log('✅ Delete button clicked successfully');
            await sleep(1000); // Wait for deletion to process
            return true;
        } catch (e) {
            console.log(`⚠️ Direct click failed: ${e.message}, trying MouseEvent...`);
            
            // Try MouseEvent
            const clickEvent = new MouseEvent('click', {
                view: window,
                bubbles: true,
                cancelable: true,
                buttons: 1
            });
            deleteButton.dispatchEvent(clickEvent);
            console.log('✅ Delete button clicked via MouseEvent');
            await sleep(1000);
            return true;
        }
    } catch (error) {
        console.error('❌ Error clicking delete button:', error);
        return false; // Don't fail the whole process if delete fails
    }
}

// Upload image file using FileList
async function uploadImage(fileInput, file) {
    try {
        // Create a new FileList using DataTransfer
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;

        // Trigger change event to notify the page
        const changeEvent = new Event('change', { bubbles: true, cancelable: true });
        fileInput.dispatchEvent(changeEvent);

        // Also trigger input event
        const inputEvent = new Event('input', { bubbles: true, cancelable: true });
        fileInput.dispatchEvent(inputEvent);

        console.log(`✅ Image uploaded: ${file.name}`);

        // Wait a bit for page to process
        await sleep(1000);
        return true;
    } catch (error) {
        console.error('Error uploading image:', error);
        return false;
    }
}

// Check for and click reload button (indicates upload failed)
async function checkAndClickReloadButton() {
    try {
        console.log('\n' + '='.repeat(60));
        console.log('🔍 Checking for reload button (red reload icon)...');
        console.log('='.repeat(60));
        
        // The reload button has an SVG with:
        // - A circle with white fill-opacity="0.75"
        // - A path with specific d attribute starting with "M8.18749 13.9196"
        // - Class fill-[#F55762] or fill color #F55762 (red)
        const reloadPathPattern = 'M8.18749 13.9196';
        let reloadButton = null;
        
        // Debug: Count all SVGs on the page
        const allSvgs = document.querySelectorAll('svg');
        console.log(`📊 Found ${allSvgs.length} SVG elements on the page`);
        
        // Debug: Count paths matching the reload pattern
        const matchingPaths = document.querySelectorAll(`path[d*="${reloadPathPattern}"]`);
        console.log(`📊 Found ${matchingPaths.length} path(s) matching reload pattern "${reloadPathPattern}"`);
        
        // First try: Find SVG with the reload path and red color
        let checkedSvgs = 0;
        let pathsWithPattern = 0;
        let pathsWithRedColor = 0;
        let svgsWithCircle = 0;
        
        for (const svg of allSvgs) {
            checkedSvgs++;
            // Check for the reload path
            const path = svg.querySelector(`path[d*="${reloadPathPattern}"]`);
            if (path) {
                pathsWithPattern++;
                console.log(`  ✓ SVG #${checkedSvgs}: Found path with reload pattern`);
                
                // Check for red color - look in class attribute or computed style
                const svgClass = svg.getAttribute('class') || '';
                const pathFill = path.getAttribute('fill') || '';
                
                console.log(`    - SVG class: "${svgClass}"`);
                console.log(`    - Path fill: "${pathFill}"`);
                
                // Check for red color (#F55762) - handle both class format and direct fill
                const hasRedColor = svgClass.includes('F55762') || 
                                   svgClass.includes('#F55762') ||
                                   pathFill === '#F55762' ||
                                   pathFill.toLowerCase() === '#f55762';
                
                if (hasRedColor) {
                    pathsWithRedColor++;
                    console.log(`    ✓ Red color detected! (#F55762)`);
                    
                    // Also verify it has a circle (part of reload button structure)
                    const circle = svg.querySelector('circle');
                    if (circle) {
                        svgsWithCircle++;
                        console.log(`    ✓ Circle element found (reload button structure confirmed)`);
                        
                        // Find the clickable parent (button, span, div, or the SVG itself)
                        let clickableElement = svg;
                        let parent = svg.parentElement;
                        let parentLevel = 0;
                        
                        console.log(`    🔍 Searching for clickable parent element...`);
                        while (parent && parent !== document.body) {
                            parentLevel++;
                            const tagName = parent.tagName.toLowerCase();
                            const isClickable = tagName === 'button' || tagName === 'span' || tagName === 'div' || tagName === 'a';
                            const isVisible = parent.offsetParent !== null;
                            
                            console.log(`      Level ${parentLevel}: <${tagName}> - Clickable: ${isClickable}, Visible: ${isVisible}`);
                            
                            if (isClickable) {
                                if (isVisible) {
                                    console.log(`    ✅ Found clickable parent: <${tagName}> at level ${parentLevel}`);
                                    console.log(`      Element details:`, parent);
                                    reloadButton = parent;
                                    break;
                                } else {
                                    console.log(`      ⚠️ Clickable element found but not visible`);
                                }
                            }
                            parent = parent.parentElement;
                        }
                        
                        // If no parent button found, try clicking the SVG itself
                        if (!reloadButton && svg.offsetParent !== null) {
                            console.log(`    ✅ No parent button found, using SVG element itself`);
                            console.log(`      SVG element details:`, svg);
                            reloadButton = svg;
                        } else if (!reloadButton) {
                            console.log(`    ⚠️ SVG element is not visible`);
                        }
                        
                        if (reloadButton) {
                            console.log(`\n✅ RELOAD BUTTON FOUND (Method 1: SVG search)`);
                            break;
                        }
                    } else {
                        console.log(`    ⚠️ No circle element found (might not be reload button)`);
                    }
                } else {
                    console.log(`    ⚠️ Red color not detected`);
                }
            }
        }
        
        console.log(`\n📊 Summary of Method 1:`);
        console.log(`  - SVGs checked: ${checkedSvgs}`);
        console.log(`  - Paths with reload pattern: ${pathsWithPattern}`);
        console.log(`  - Paths with red color: ${pathsWithRedColor}`);
        console.log(`  - SVGs with circle: ${svgsWithCircle}`);
        
        // Second try: Look for any element with the reload path (more flexible)
        if (!reloadButton) {
            console.log(`\n🔄 Trying Method 2: Direct path search...`);
            const paths = document.querySelectorAll(`path[d*="${reloadPathPattern}"]`);
            console.log(`  Found ${paths.length} path(s) with reload pattern`);
            
            for (let i = 0; i < paths.length; i++) {
                const path = paths[i];
                const svg = path.closest('svg');
                if (svg) {
                    console.log(`  Checking path #${i + 1}...`);
                    const svgClass = svg.getAttribute('class') || '';
                    const pathFill = path.getAttribute('fill') || '';
                    
                    console.log(`    - SVG class: "${svgClass}"`);
                    console.log(`    - Path fill: "${pathFill}"`);
                    
                    if (svgClass.includes('F55762') || pathFill === '#F55762' || pathFill.toLowerCase() === '#f55762') {
                        console.log(`    ✓ Red color detected!`);
                        let parent = svg.parentElement;
                        let parentLevel = 0;
                        
                        while (parent && parent !== document.body) {
                            parentLevel++;
                            const tagName = parent.tagName.toLowerCase();
                            if (tagName === 'button' || tagName === 'span' || tagName === 'div' || tagName === 'a') {
                                const isVisible = parent.offsetParent !== null;
                                console.log(`      Level ${parentLevel}: <${tagName}> - Visible: ${isVisible}`);
                                
                                if (isVisible) {
                                    console.log(`    ✅ Found clickable parent: <${tagName}>`);
                                    console.log(`      Element details:`, parent);
                                    reloadButton = parent;
                                    break;
                                }
                            }
                            parent = parent.parentElement;
                        }
                        if (reloadButton) {
                            console.log(`\n✅ RELOAD BUTTON FOUND (Method 2: Direct path search)`);
                            break;
                        }
                    } else {
                        console.log(`    ⚠️ Red color not detected`);
                    }
                }
            }
        }
        
        if (!reloadButton) {
            console.log(`\n✅ No reload button found - image upload appears successful`);
            console.log('='.repeat(60));
            return false; // No reload button means upload was successful
        }
        
        console.log(`\n🖱️ Attempting to click reload button...`);
        console.log(`  Element type: ${reloadButton.tagName}`);
        console.log(`  Element class: ${reloadButton.className || '(none)'}`);
        console.log(`  Element ID: ${reloadButton.id || '(none)'}`);
        
        // Scroll into view
        console.log(`  Scrolling element into view...`);
        reloadButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(300);
        
        // Try to click
        try {
            console.log(`  Attempting direct .click()...`);
            reloadButton.click();
            console.log(`✅ Reload button clicked successfully via .click()`);
            await sleep(2000); // Wait for reupload to process
            console.log('='.repeat(60));
            return true;
        } catch (e) {
            console.log(`  ⚠️ Direct click failed: ${e.message}`);
            console.log(`  Trying MouseEvent...`);
            
            // Try MouseEvent
            const clickEvent = new MouseEvent('click', {
                view: window,
                bubbles: true,
                cancelable: true,
                buttons: 1
            });
            reloadButton.dispatchEvent(clickEvent);
            console.log(`✅ Reload button clicked successfully via MouseEvent`);
            await sleep(2000);
            console.log('='.repeat(60));
            return true;
        }
    } catch (error) {
        console.error('❌ Error checking/clicking reload button:', error);
        console.error('  Error stack:', error.stack);
        console.log('='.repeat(60));
        return false;
    }
}

// Click start button
async function clickStartButton() {
    try {
        const pageType = detectPageType();
        const expectedText = pageType === 'hailuoai_video' ? '25' : '0';
        console.log(`🔍 Looking for start button on ${pageType} (button with "${expectedText}" text)...`);
        
        // Retry logic - button might appear after page processes upload
        let foundButton = null;
        const maxRetries = 5;
        
        for (let retry = 0; retry < maxRetries && !foundButton; retry++) {
            if (retry > 0) {
                console.log(`⏳ Retry ${retry}/${maxRetries - 1}: Waiting for button to appear...`);
                await sleep(1000); // Wait 1 second between retries
            }
            
            const buttons = document.querySelectorAll('button');
            console.log(`🔍 Attempt ${retry + 1}: Found ${buttons.length} buttons on the page`);
            
            // Helper function to extract button text (handles nested elements)
            const getButtonText = (button) => {
                // Try textContent first (includes all nested text)
                let text = (button.textContent || '').trim();
                // If empty or doesn't contain number, try innerText
                if (!text || !/[0-9]/.test(text)) {
                    text = (button.innerText || '').trim();
                }
                // Also check span elements inside button for numbers
                const spans = button.querySelectorAll('span');
                for (const span of spans) {
                    const spanText = (span.textContent || span.innerText || '').trim();
                    if (spanText && /[0-9]/.test(spanText)) {
                        text = spanText.trim();
                        break;
                    }
                }
                return text;
            };
            
            // First, try to find button with class 'new-color-btn-bg' and expected text
            for (const button of buttons) {
                const text = getButtonText(button);
                const isVisible = button.offsetParent !== null || 
                                 button.offsetWidth > 0 || 
                                 button.offsetHeight > 0;
                const hasClass = button.classList.contains('new-color-btn-bg');
                const hasExpectedText = text.includes(expectedText);
                
                if (hasExpectedText && hasClass) {
                    // Check if button is actually visible (not hidden by CSS)
                    const style = window.getComputedStyle(button);
                    const isReallyVisible = style.display !== 'none' && 
                                           style.visibility !== 'hidden' &&
                                           style.opacity !== '0';
                    
                    if (isReallyVisible || isVisible) {
                        console.log(`✅ Found start button: "${text}" (visible: ${isVisible}, has class: ${hasClass})`);
                        foundButton = button;
                        break;
                    }
                }
            }
            
            // If not found, try with class but any numeric text (0 or 25)
            if (!foundButton) {
                console.log('⚠️ Button with expected text not found, trying with class and any number...');
                for (const button of buttons) {
                    const text = getButtonText(button);
                    const isVisible = button.offsetParent !== null || 
                                     button.offsetWidth > 0 || 
                                     button.offsetHeight > 0;
                    const hasClass = button.classList.contains('new-color-btn-bg');
                    const hasNumber = /[0-9]/.test(text);
                    
                    if (hasNumber && hasClass) {
                        const style = window.getComputedStyle(button);
                        const isReallyVisible = style.display !== 'none' && 
                                               style.visibility !== 'hidden' &&
                                               style.opacity !== '0';
                        
                        if (isReallyVisible || isVisible) {
                            console.log(`✅ Found start button with class and number: "${text}"`);
                            foundButton = button;
                            break;
                        }
                    }
                }
            }
            
            // Try without class requirement but with expected text
            if (!foundButton) {
                console.log('⚠️ Button with class not found, trying without class requirement...');
                for (const button of buttons) {
                    const text = getButtonText(button);
                    const isVisible = button.offsetParent !== null || 
                                     button.offsetWidth > 0 || 
                                     button.offsetHeight > 0;
                    const hasExpectedText = text.includes(expectedText);
                    
                    if (hasExpectedText && isVisible) {
                        console.log(`✅ Found start button (without class check): "${text}"`);
                        foundButton = button;
                        break;
                    }
                }
            }
            
            // Also try looking for buttons with class 'new-color-btn-bg' (fallback - any button with this class)
            if (!foundButton) {
                console.log('⚠️ Button with expected text not found, trying with class only...');
                for (const button of buttons) {
                    const hasClass = button.classList.contains('new-color-btn-bg');
                    
                    if (hasClass) {
                        const style = window.getComputedStyle(button);
                        const isReallyVisible = style.display !== 'none' && 
                                               style.visibility !== 'hidden' &&
                                               style.opacity !== '0';
                        const isVisible = button.offsetParent !== null || 
                                         button.offsetWidth > 0 || 
                                         button.offsetHeight > 0;
                        const text = getButtonText(button);
                        
                        // Be more lenient - if it has the class and seems visible, use it
                        if (isReallyVisible || (isVisible && button.offsetWidth > 30 && button.offsetHeight > 20)) {
                            console.log(`✅ Found potential start button with class: "${text}" (width: ${button.offsetWidth}, height: ${button.offsetHeight})`);
                            foundButton = button;
                            break;
                        }
                    }
                }
            }
        }
        
        if (!foundButton) {
            // Log available buttons for debugging - especially those with the class we're looking for
            console.error('❌ Start button not found after all retries.');
            console.error(`🔍 Page type: ${pageType}, Expected text: "${expectedText}"`);
            console.error('📋 All buttons with class "new-color-btn-bg":');
            
            const allButtons = document.querySelectorAll('button');
            let foundClassButtons = 0;
            
            allButtons.forEach((btn, idx) => {
                const hasClass = btn.classList.contains('new-color-btn-bg');
                if (hasClass) {
                    foundClassButtons++;
                    const txt = getButtonText(btn);
                    const vis = btn.offsetParent !== null;
                    const style = window.getComputedStyle(btn);
                    const isReallyVisible = style.display !== 'none' && 
                                           style.visibility !== 'hidden' &&
                                           style.opacity !== '0';
                    const rect = btn.getBoundingClientRect();
                    
                    console.log(`  Button ${idx} (with class):`);
                    console.log(`    Text: "${txt}"`);
                    console.log(`    Visible: ${vis || isReallyVisible}`);
                    console.log(`    Display: ${style.display}, Visibility: ${style.visibility}, Opacity: ${style.opacity}`);
                    console.log(`    Size: ${rect.width}x${rect.height}, Position: (${rect.left}, ${rect.top})`);
                    console.log(`    Has "0": ${txt.includes('0')}, Has "25": ${txt.includes('25')}, Has "${expectedText}": ${txt.includes(expectedText)}`);
                    console.log(`    HTML: ${btn.outerHTML.substring(0, 200)}...`);
                }
            });
            
            if (foundClassButtons === 0) {
                console.error('⚠️ No buttons found with class "new-color-btn-bg"!');
                console.error('📋 All visible buttons on page:');
                allButtons.forEach((btn, idx) => {
                    const txt = getButtonText(btn);
                    const vis = btn.offsetParent !== null;
                    if (vis && txt) {
                        console.log(`  Button ${idx}: "${txt.substring(0, 50)}"`);
                    }
                });
            }
            
            return false;
        }
        
        // Scroll button into view
        foundButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(300);
        
        // Focus the button
        foundButton.focus();
        await sleep(200);
        
        // Try multiple click methods
        try {
            console.log('🖱️ Attempting to click button...');
            foundButton.click();
            console.log('✅ Button clicked via .click()');
            await sleep(300);
            return true;
        } catch (e) {
            console.log(`⚠️ Direct click failed: ${e.message}, trying MouseEvent...`);
        }
        
        // Try MouseEvent
        try {
            const clickEvent = new MouseEvent('click', {
                view: window,
                bubbles: true,
                cancelable: true,
                buttons: 1
            });
            foundButton.dispatchEvent(clickEvent);
            console.log('✅ Button clicked via MouseEvent');
            await sleep(300);
            return true;
        } catch (e) {
            console.log(`⚠️ MouseEvent failed: ${e.message}, trying mousedown/mouseup...`);
        }
        
        // Try mousedown/mouseup sequence
        try {
            foundButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, buttons: 1 }));
            await sleep(50);
            foundButton.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, buttons: 1 }));
            await sleep(50);
            foundButton.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, buttons: 1 }));
            console.log('✅ Button clicked via mousedown/mouseup sequence');
            await sleep(300);
            return true;
        } catch (e) {
            console.error(`❌ All click methods failed: ${e.message}`);
            return false;
        }
    } catch (error) {
        console.error('❌ Error clicking start button:', error);
        return false;
    }
}

// Sleep function
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Find the page's actual file input (exclude temporary ones)
function findPageFileInput() {
    const allInputs = document.querySelectorAll('input[type="file"]');
    console.log(`🔍 Found ${allInputs.length} file input(s)`);
    
    // Filter out temporary inputs created by the bot
    for (const input of allInputs) {
        if (input.id && input.id.startsWith('bot-temp-file-input-')) {
            console.log('⏭️ Skipping temporary file input:', input.id);
            continue;
        }
        // This is likely the page's actual input
        console.log('✅ Found page file input:', input);
        return input;
    }
    
    // If no temporary inputs found, return the first one
    if (allInputs.length > 0) {
        console.log('✅ Using first file input found');
        return allInputs[0];
    }
    
    return null;
}

// Process uploads
async function processUploads(fileObjects, promptText) {
    uploadState.isRunning = true;
    uploadState.fileObjects = fileObjects;
    uploadState.prompt = promptText;
    uploadState.shouldStop = false;
    uploadState.currentIndex = 0;

    const uploadDelay = 10 * 1000; // 10 seconds

    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 Starting upload process for ${fileObjects.length} images`);
    console.log(`📝 Prompt: ${promptText.substring(0, 50)}...`);
    console.log('='.repeat(60));

    for (let i = 0; i < fileObjects.length; i++) {
        if (uploadState.shouldStop) {
            console.log('⏹️ Upload stopped by user');
            sendStatusUpdate({
                lastAction: 'Upload stopped by user',
                isRunning: false
            });
            break;
        }

        uploadState.currentIndex = i + 1;
        const fileName = fileObjects[i].name;
        const currentNum = i + 1;

        console.log(`\n${'='.repeat(60)}`);
        console.log(`📸 Processing image ${currentNum}/${fileObjects.length}: ${fileName}`);
        console.log('='.repeat(60));

        // Update status
        sendStatusUpdate({
            currentImage: fileName,
            progress: `${currentNum}/${fileObjects.length}`,
            lastAction: `Processing image ${currentNum}/${fileObjects.length}: ${fileName}`,
            isRunning: true,
            imageCount: fileObjects.length
        });

        // =========================================================================
        // Step 1: Find file input on the page (retry logic)
        // =========================================================================
        console.log('\n📤 Step 1: Finding file input...');
        sendStatusUpdate({
            lastAction: `Finding upload field for image ${currentNum}/${fileObjects.length}`,
            progress: `${currentNum}/${fileObjects.length}`,
            currentImage: fileName
        });
        
        let fileInput = null;
        for (let retry = 0; retry < 3; retry++) {
            fileInput = findPageFileInput();
            if (fileInput) break;
            console.log(`⏳ Retry ${retry + 1}/3: File input not found, waiting...`);
            await sleep(500);
        }
        
        if (!fileInput) {
            const errorMsg = `File input not found for image ${currentNum}: ${fileName}`;
            console.error(`❌ ${errorMsg}`);
            sendError(
                'File Input Error',
                errorMsg,
                `Could not find the upload field (input[type="file"]) on the page. Make sure the page is fully loaded.`
            );
            continue;
        }
        console.log('✅ File input found:', fileInput);

        // Step 1.5: Click delete button for subsequent images (after first cycle)
        if (currentNum > 1) {
            console.log('\n🗑️ Step 1.5: Clicking delete button to remove previous image...');
            sendStatusUpdate({
                lastAction: `Removing previous image before uploading ${currentNum}/${fileObjects.length}...`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
            
            const deleteClicked = await clickDeleteButton();
            if (deleteClicked) {
                console.log('✅ Previous image deleted successfully');
                await sleep(1500); // Wait for deletion to complete
            } else {
                console.log('⚠️ Delete button not found or not clicked - continuing anyway');
                // Don't fail the process if delete doesn't work
            }
        }

        // =========================================================================
        // Step 2: Upload image using the page's file input (with retry logic)
        // =========================================================================
        const file = fileObjects[i];
        let uploadSuccess = false;
        const maxUploadRetries = 3;
        
        for (let uploadRetry = 0; uploadRetry < maxUploadRetries; uploadRetry++) {
            console.log(`\n📤 Step 2: Uploading image ${fileName}${uploadRetry > 0 ? ` (Retry ${uploadRetry + 1}/${maxUploadRetries})` : ''}...`);
            sendStatusUpdate({
                lastAction: `Uploading image ${currentNum}/${fileObjects.length}: ${fileName}${uploadRetry > 0 ? ` (Retry ${uploadRetry + 1}/${maxUploadRetries})` : ''}`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
            
            uploadSuccess = await uploadImage(fileInput, file);
            if (uploadSuccess) {
                console.log(`✅ Image uploaded successfully: ${fileName}`);
                await sleep(3000); // Wait longer for page to process the upload
                break; // Success, exit retry loop
            } else {
                const errorMsg = `Failed to upload image ${currentNum}: ${fileName} (Attempt ${uploadRetry + 1}/${maxUploadRetries})`;
                console.error(`❌ ${errorMsg}`);
                
                if (uploadRetry < maxUploadRetries - 1) {
                    // Not the last retry, wait and try again
                    console.log(`⏳ Retrying upload in 2 seconds...`);
                    await sleep(2000);
                } else {
                    // Last retry failed
                    sendError(
                        'Image Upload Error',
                        `Failed to upload image after ${maxUploadRetries} attempts: ${fileName}`,
                        `Could not upload the file to the page's file input after ${maxUploadRetries} retries. File type: ${file.type}, Size: ${file.size} bytes`
                    );
                }
            }
        }
        
        if (!uploadSuccess) {
            // Upload failed after all retries, skip this image
            console.error(`❌ Skipping image ${currentNum} due to upload failure`);
            continue;
        }

        // =========================================================================
        // Step 3: Fill prompt (Only after successful upload, and ONLY on the first image)
        // =========================================================================
        if (currentNum === 1) {
            console.log('\n📝 Step 3: Filling prompt field (First Image Only)...');
            sendStatusUpdate({
                lastAction: `Filling prompt for image ${currentNum}/${fileObjects.length}`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
            
            const promptFilled = await fillPrompt(promptText);
            if (!promptFilled) {
                const errorMsg = `Failed to fill prompt for image ${currentNum}: ${fileName}`;
                console.error(`❌ ${errorMsg}`);
                sendError(
                    'Prompt Fill Error',
                    errorMsg,
                    `Could not find or fill the prompt field (#video-create-textarea). Make sure the page is fully loaded.`
                );
                uploadState.shouldStop = true;
                break; 
            }
            console.log('✅ Prompt filled successfully');
            await sleep(1000); // Wait for prompt to be processed
        } else {
            console.log('\n📝 Step 3: Skipping prompt field (Image > 1)...');
            sendStatusUpdate({
                lastAction: `Skipping prompt, processing image ${currentNum}/${fileObjects.length}`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
            await sleep(500);
        }

        // =========================================================================
        // Step 3.5: Check for reload button (indicates upload failed, need to reupload)
        // =========================================================================
        console.log('\n' + '='.repeat(60));
        console.log(`🔄 Step 3.5: Checking for reload button (upload verification)`);
        console.log(`   Image: ${currentNum}/${fileObjects.length} - ${fileName}`);
        console.log('='.repeat(60));
        sendStatusUpdate({
            lastAction: `Checking upload status for image ${currentNum}/${fileObjects.length}...`,
            progress: `${currentNum}/${fileObjects.length}`,
            currentImage: fileName
        });
        
        // Wait a bit for page to process upload and show reload button if needed
        console.log('⏳ Waiting 2 seconds for page to process upload...');
        await sleep(2000);
        
        console.log('\n🔍 First reload button check...');
        const reloadButtonFound = await checkAndClickReloadButton();
        if (reloadButtonFound) {
            console.log('\n⚠️ RELOAD BUTTON WAS FOUND AND CLICKED');
            console.log('   This indicates the image upload failed. Reupload triggered.');
            sendStatusUpdate({
                lastAction: `Image upload failed, reuploading ${currentNum}/${fileObjects.length}...`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
            
            // Wait for reupload to complete
            console.log('⏳ Waiting 3 seconds for reupload to process...');
            await sleep(3000);
            
            // Check again to see if reload button is still there (upload might have failed again)
            console.log('\n🔍 Second reload button check (verifying reupload)...');
            const stillReloading = await checkAndClickReloadButton();
            if (stillReloading) {
                console.log('\n⚠️ WARNING: Reload button still present after reupload attempt');
                console.log('   The reupload may have failed. Continuing anyway...');
                sendStatusUpdate({
                    lastAction: `Reupload attempted for image ${currentNum}/${fileObjects.length} (button still present)`,
                    progress: `${currentNum}/${fileObjects.length}`,
                    currentImage: fileName
                });
                await sleep(2000);
            } else {
                console.log('\n✅ SUCCESS: Reload button no longer present');
                console.log('   Reupload appears to have been successful!');
                sendStatusUpdate({
                    lastAction: `Reupload successful for image ${currentNum}/${fileObjects.length}`,
                    progress: `${currentNum}/${fileObjects.length}`,
                    currentImage: fileName
                });
            }
        } else {
            console.log('\n✅ No reload button found - image upload appears successful');
            console.log('   Proceeding to next step...');
        }
        console.log('='.repeat(60));

        // Step 4: Wait 5 seconds before clicking start button
        console.log('\n⏳ Step 4: Waiting 5 seconds before clicking start button...');
        const waitBeforeButton = 5 * 1000; // 5 seconds in milliseconds
        const buttonClickTime = new Date(Date.now() + waitBeforeButton);
        
        sendStatusUpdate({
            lastAction: `Waiting 5 seconds... Will click start button at ${buttonClickTime.toLocaleTimeString()}`,
            progress: `${currentNum}/${fileObjects.length}`,
            currentImage: fileName
        });
        
        // Wait 5 seconds with status updates and ability to stop
        const waitStart = Date.now();
        while (Date.now() - waitStart < waitBeforeButton) {
            if (uploadState.shouldStop) {
                console.log('⏹️ Upload stopped during wait');
                break;
            }
            
            const elapsed = Date.now() - waitStart;
            const secondsRemaining = Math.ceil((waitBeforeButton - elapsed) / 1000);
            
            // Update status every second for shorter wait
            if (elapsed % 1000 < 500) {
                sendStatusUpdate({
                    lastAction: `Waiting ${secondsRemaining} seconds before clicking start button...`,
                    progress: `${currentNum}/${fileObjects.length}`,
                    currentImage: fileName
                });
                console.log(`   ⏱️ ${secondsRemaining} seconds remaining...`);
            }
            
            await sleep(500); // Check every 0.5 seconds for more responsive updates
        }
        
        if (uploadState.shouldStop) {
            console.log('⏹️ Upload stopped by user');
            sendStatusUpdate({
                lastAction: 'Upload stopped by user',
                isRunning: false
            });
            break;
        }

        // Step 4.5: Check queue before clicking start button
        console.log('\n📊 Step 4.5: Checking queue status...');
        sendStatusUpdate({
            lastAction: `Checking queue status before starting image ${currentNum}/${fileObjects.length}...`,
            progress: `${currentNum}/${fileObjects.length}`,
            currentImage: fileName
        });
        
        const queueAvailable = await waitForQueueAvailable();
        if (!queueAvailable) {
            const errorMsg = `Queue is full or unavailable for image ${currentNum}: ${fileName}`;
            console.error(`❌ ${errorMsg}`);
            sendError(
                'Queue Error',
                errorMsg,
                'The queue is full (10/10) and did not clear within 5 minutes. Please check the website manually and try again.'
            );
            uploadState.shouldStop = true;
            break;
        }
        
        // Step 5: Click start button
        console.log('\n🎬 Step 5: Clicking start button...');
        sendStatusUpdate({
            lastAction: `Clicking start button for image ${currentNum}/${fileObjects.length}`,
            progress: `${currentNum}/${fileObjects.length}`,
            currentImage: fileName
        });
        
        const buttonClicked = await clickStartButton();
        if (!buttonClicked) {
            const pageType = detectPageType();
            const expectedText = pageType === 'hailuoai_video' ? '25' : '0';
            const errorMsg = `Failed to click start button for image ${currentNum}: ${fileName}`;
            console.error(`❌ ${errorMsg}`);
            sendError(
                'Button Click Error',
                errorMsg,
                `Could not find or click the start button (button with "${expectedText}" text and class "new-color-btn-bg"). ` +
                `Make sure the page is fully loaded and the button is visible.`
            );
            // Continue anyway - maybe button was clicked but detection failed
        } else {
            console.log('✅ Start button clicked successfully');
            sendStatusUpdate({
                lastAction: `✅ Start button clicked for image ${currentNum}/${fileObjects.length}`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName
            });
        }
        await sleep(5000); // Wait 5 seconds after clicking start button

        // Step 6: Wait 10 seconds (except for last image)
        if (i < fileObjects.length - 1) {
            const nextUploadTime = new Date(Date.now() + uploadDelay);
            console.log(`\n⏳ Step 6: Waiting 10 seconds before next upload...`);
            console.log(`   Next upload at: ${nextUploadTime.toLocaleTimeString()}`);
            
            sendStatusUpdate({
                lastAction: `Waiting 10 seconds... Next upload at ${nextUploadTime.toLocaleTimeString()}`,
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName,
                isRunning: true
            });
            
            // Wait with ability to stop
            const waitStart = Date.now();
            while (Date.now() - waitStart < uploadDelay) {
                if (uploadState.shouldStop) break;
                await sleep(1000); // Check every 1 second (faster updates for shorter wait)
                const elapsed = Date.now() - waitStart;
                const secondsRemaining = Math.ceil((uploadDelay - elapsed) / 1000);
                
                // Update status every 5 seconds
                if (elapsed % 5000 < 1000) {
                    sendStatusUpdate({
                        lastAction: `Waiting... ${secondsRemaining} seconds remaining`,
                        progress: `${currentNum}/${fileObjects.length}`,
                        currentImage: fileName,
                        isRunning: true
                    });
                }
            }

            if (uploadState.shouldStop) break;

            // Step 7: Continue to next image without refreshing
            console.log('\n⏭️ Step 7: Continuing to next image without page refresh...');
            sendStatusUpdate({
                lastAction: 'Preparing for next image...',
                progress: `${currentNum}/${fileObjects.length}`,
                currentImage: fileName,
                isRunning: true
            });
            
            await sleep(2000); // Small delay before starting next image
            // Continue loop to process next image
        }
    }

    uploadState.isRunning = false;
    sendStatusUpdate({
        lastAction: '✅ All uploads completed!',
        progress: `${fileObjects.length}/${fileObjects.length}`,
        isRunning: false,
        currentImage: '-'
    });
    console.log(`\n${'='.repeat(60)}`);
    console.log('✅ All uploads completed!');
    console.log('='.repeat(60));
}

// Send status update to popup
function sendStatusUpdate(data) {
    try {
        chrome.runtime.sendMessage({
            action: 'statusUpdate',
            ...data
        }).catch((error) => {
            // Popup might be closed or connection lost, ignore error
            // Only log if it's not a connection error
            if (error && !error.message.includes('Could not establish connection') && 
                !error.message.includes('Receiving end')) {
                console.warn('Status update send error:', error);
            }
        });
    } catch (error) {
        // Ignore synchronous errors
        console.warn('Error sending status update:', error);
    }
}

// Send error message to popup
function sendError(errorType, errorMessage, errorDetails = '') {
    console.error(`❌ ${errorType}: ${errorMessage}`, errorDetails);
    
    try {
        chrome.runtime.sendMessage({
            action: 'error',
            errorType: errorType,
            errorMessage: errorMessage,
            errorDetails: errorDetails
        }).catch((error) => {
            // Popup might be closed, ignore connection errors
            if (error && !error.message.includes('Could not establish connection') && 
                !error.message.includes('Receiving end')) {
                console.warn('Error send error:', error);
            }
        });
    } catch (error) {
        console.warn('Error sending error message:', error);
    }
    
    // Also update status
    sendStatusUpdate({
        lastAction: `❌ ${errorType}: ${errorMessage}`,
        isRunning: uploadState.isRunning
    });
}

// Listen for messages from popup
// Remove existing listener if this script is injected multiple times
if (window.uploadBotMessageListener) {
    chrome.runtime.onMessage.removeListener(window.uploadBotMessageListener);
}

const messageListener = (message, sender, sendResponse) => {
    if (message.action === 'checkUploadField') {
        try {
            const detected = checkUploadField();
            console.log('Upload field check response:', detected);
            sendResponse({ detected, success: true });
        } catch (error) {
            console.error('Error checking upload field:', error);
            sendResponse({ detected: false, success: false, error: error.message });
        }
        return true; // Return true to indicate we'll send response asynchronously
    }

    if (message.action === 'startUpload') {
        // Get file input to upload files
        const pageFileInput = document.querySelector('input[type="file"]');
        if (!pageFileInput) {
            const errorMsg = 'Upload field not found on the page';
            console.error(`❌ ${errorMsg}`);
            sendError(
                'Upload Field Error',
                errorMsg,
                'Could not find input[type="file"] on the page. Make sure you are on the correct page and it is fully loaded.'
            );
            sendResponse({ success: false, error: errorMsg });
            return true;
        }

        console.log('✅ Found page file input:', pageFileInput);

        // Store prompt for use
        uploadState.prompt = message.prompt;
        
        // Create a hidden file input to capture files in content script context
        const hiddenInput = document.createElement('input');
        hiddenInput.type = 'file';
        hiddenInput.multiple = true;
        hiddenInput.accept = 'image/*';
        // Note: webkitdirectory might not work on programmatically created inputs
        // Users can select multiple files manually, or use Ctrl/Cmd+Click to select a folder
        hiddenInput.style.display = 'none';
        hiddenInput.id = 'bot-temp-file-input-' + Date.now(); // Unique ID
        document.body.appendChild(hiddenInput);
        
        console.log('📁 Created temporary file input, opening file picker...');
        
        // Listen for file selection
        const fileHandler = async (e) => {
            console.log('📂 Files selected:', e.target.files.length);
            
            // Remove the hidden input IMMEDIATELY to avoid confusion
            hiddenInput.removeEventListener('change', fileHandler);
            if (document.body.contains(hiddenInput)) {
                document.body.removeChild(hiddenInput);
                console.log('✅ Removed temporary file input');
            }
            
            const allFiles = Array.from(e.target.files);
            const files = allFiles.filter(f => f.type.startsWith('image/'));
            
            if (allFiles.length === 0) {
                const errorMsg = 'No files selected';
                console.error(`❌ ${errorMsg}`);
                uploadState.isRunning = false;
                sendError(
                    'File Selection Error',
                    errorMsg,
                    'The file picker was opened but no files were selected. Please select image files and try again.'
                );
                sendStatusUpdate({ 
                    isRunning: false,
                    lastAction: '❌ No files selected'
                });
                return;
            }
            
            if (files.length === 0) {
                const errorMsg = 'No image files selected';
                console.error(`❌ ${errorMsg}`);
                uploadState.isRunning = false;
                sendError(
                    'File Type Error',
                    errorMsg,
                    `Selected ${allFiles.length} file(s), but none are images. Please select image files (jpg, png, gif, etc.).`
                );
                sendStatusUpdate({ 
                    isRunning: false,
                    lastAction: '❌ No image files selected'
                });
                return;
            }
            
            console.log(`✅ Selected ${files.length} image files`);
            
            // Start processing with selected files
            uploadState.isRunning = true;
            sendStatusUpdate({ 
                isRunning: true,
                imageCount: files.length,
                lastAction: `Selected ${files.length} images, starting upload...`
            });
            
            // Wait a moment for the DOM to stabilize after removing hidden input
            await sleep(300);
            
            // Start upload process - store files in closure to avoid scope issues
            const selectedFiles = files; // Store in const for closure
            processUploads(selectedFiles, uploadState.prompt).catch(error => {
                console.error('❌ Upload process error:', error);
                console.error('Error stack:', error.stack);
                uploadState.isRunning = false;
                
                // Send detailed error
                sendError(
                    'Upload Process Error',
                    error.message || 'Unknown error occurred',
                    `Error details: ${error.toString()}\nStack: ${error.stack || 'No stack trace'}`
                );
                
                sendStatusUpdate({ 
                    isRunning: false,
                    lastAction: `❌ Error: ${error.message || 'Unknown error'}`
                });
            });
        };
        
        hiddenInput.addEventListener('change', fileHandler);
        
        // Trigger file selection
        setTimeout(() => {
            try {
                hiddenInput.click();
                console.log('✅ File picker triggered');
            } catch (error) {
                const errorMsg = 'Failed to open file picker';
                console.error(`❌ ${errorMsg}:`, error);
                sendError(
                    'File Picker Error',
                    errorMsg,
                    `Error: ${error.message || error.toString()}\n` +
                    `This usually happens if:\n` +
                    `1. The file picker is blocked by browser security\n` +
                    `2. The click event is not user-initiated\n` +
                    `Try clicking the "Start Upload" button again.`
                );
                if (document.body.contains(hiddenInput)) {
                    document.body.removeChild(hiddenInput);
                }
                uploadState.isRunning = false;
                sendResponse({ success: false, error: errorMsg });
            }
        }, 100);
        
        sendResponse({ 
            success: true,
            message: 'File picker will open - please select your images folder' 
        });
        return true; // Keep channel open
    }

    if (message.action === 'stopUpload') {
        uploadState.shouldStop = true;
        uploadState.isRunning = false;
        sendStatusUpdate({ isRunning: false });
        sendResponse({ success: true });
        return true;
    }

    return false; // Don't keep channel open for unknown messages
};

// Register the message listener
chrome.runtime.onMessage.addListener(messageListener);
window.uploadBotMessageListener = messageListener;

// Check if we need to resume upload after page reload
async function checkResumeUpload() {
    try {
        const result = await chrome.storage.local.get(['resumeUpload', 'uploadFiles', 'uploadPrompt', 'currentIndex']).catch(err => {
            // Handle storage errors gracefully
            if (err.message && err.message.includes('Transaction')) {
                console.warn('⚠️ Storage transaction error (likely temporary), retrying...');
                // Retry after a short delay
                return new Promise(resolve => {
                    setTimeout(() => {
                        chrome.storage.local.get(['resumeUpload', 'uploadFiles', 'uploadPrompt', 'currentIndex'])
                            .then(resolve)
                            .catch(() => resolve({})); // Return empty on retry failure
                    }, 100);
                });
            }
            throw err;
        });
        
        if (result.resumeUpload && result.uploadFiles && result.uploadPrompt) {
            console.log('🔄 Resuming upload after page reload...');
            console.log(`   Current index: ${result.currentIndex || 0}, Total files: ${result.uploadFiles.length}`);
            
            // Convert stored file info back to File objects (we can't fully restore File objects,
            // but we can restore the file names and try to continue)
            // Actually, we can't restore File objects from storage, so we'll need a different approach
            // For now, let's just log and clear the resume flag
            console.warn('⚠️ Cannot fully resume upload after reload - File objects cannot be restored');
            
            // Remove with error handling
            try {
                await chrome.storage.local.remove(['resumeUpload', 'uploadFiles', 'uploadPrompt', 'currentIndex']);
            } catch (removeError) {
                console.warn('⚠️ Could not clear resume state:', removeError);
                // Continue anyway
            }
            
            sendStatusUpdate({
                lastAction: '⚠️ Page reloaded - upload cannot be automatically resumed. Please restart.',
                isRunning: false
            });
        }
    } catch (error) {
        console.error('Error checking resume upload:', error);
        // Don't throw - this is not critical
    }
}

// Initialize and check upload field
(function init() {
    console.log('✅ Upload Bot content script loaded');
    
    // Check if we need to resume upload
    checkResumeUpload();
    
    // Check if DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(() => {
                const detected = checkUploadField();
                if (detected) {
                    console.log('✅ Upload field detected');
                } else {
                    console.log('⏳ Upload field not found yet');
                }
            }, 1000);
        });
    } else {
        // DOM already loaded
        setTimeout(() => {
            const detected = checkUploadField();
            if (detected) {
                console.log('✅ Upload field detected');
            } else {
                console.log('⏳ Upload field not found yet');
            }
        }, 1000);
    }
})();

