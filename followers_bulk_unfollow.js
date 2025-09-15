// Twitter Followers Bulk Unfollow Tool
// Adds a draggable, minimizable panel to Twitter followers pages for bulk unfollowing
(function() {
    'use strict';

    // Only activate on Twitter/X domains
    if (!(location.host.includes('twitter.com') || location.host.includes('x.com'))) return;
    
    // Manager will activate on followers_you_know, followers_you_follow, and following pages
    function isTargetPage() {
        return /(\/followers_you_know|\/followers_you_follow|\/following)$/.test(location.pathname);
    }

    class TwitterFollowersBulkUnfollow {
        constructor() {
            this.selectedUsers = new Set();
            this.userElements = new Map(); // handle -> DOM element
            this.processedUsers = new Set();
            this.isMinimized = false;
            this.isUnfollowing = false;
            
            // ===== CONFIGURABLE TIMING CONSTANTS =====
            // Default values (can be overridden by user settings)
            // Updated based on proven mass-unfollow extension timings
            this.DEFAULT_SETTINGS = {
                SCAN_DELAY: 500,                    // Delay before scanning for new users (ms)
                CELL_SCROLL_WAIT: 200,              // Wait after scrolling cell into view (ms) - increased
                UNFOLLOW_DELAY: 500,                // Delay between each unfollow (ms) - reduced to match proven approach
                CONFIRMATION_TIMEOUT: 5000,         // How long to wait for confirmation dialog (ms) - increased
                CONFIRMATION_CLOSE_WAIT: 300,       // Wait after clicking confirmation button (ms) - slight reduction
                POST_UNFOLLOW_WAIT: 200,            // Wait after unfollow completion (ms) - reduced
                ELEMENT_CHECK_INTERVAL: 100,        // How often to check for elements (ms)
            };
            
            // Load user settings or use defaults
            this.loadSettings();
            // =========================================
            
            // Debounce scan to avoid excessive calls
            this.scanTimeout = null;
            
            this.init();
        }

        init() {
            this.pageType = this.getPageType();
            console.log(`CondomX: Bulk Unfollow initialized for ${this.pageType} page`);
            this.createPanel();
            this.setupObservers();
            this.scanForUsers();
        }

        getPageType() {
            const path = location.pathname;
            if (path.includes('followers_you_know')) return 'Followers You Know';
            if (path.includes('followers_you_follow')) return 'Followers You Follow';
            if (path.includes('following')) return 'Following';
            return 'Bulk Unfollow';
        }

        getInfoText() {
            const baseText = this.pageType === 'Following' 
                ? 'Select users to unfollow from your following list'
                : 'Select users to unfollow (excludes those who follow you back)';
            
            const shortcutText = '<br><small style="opacity: 0.8;">💡 <strong>Option+Click</strong> to toggle, <strong>Shift+Click</strong> for range selection</small>';
            
            return baseText + shortcutText;
        }

        createPanel() {
            // Remove existing panel if any
            const existing = document.getElementById('condomx-followers-panel');
            if (existing) existing.remove();

            const panel = document.createElement('div');
            panel.id = 'condomx-followers-panel';
            panel.className = 'condomx-followers-panel';
            
            panel.innerHTML = `
                <div class="cfp-header" id="cfp-header">
                    <div class="cfp-title">
                        <span class="cfp-icon">⚡</span>
                        <span>${this.pageType}</span>
                        <span class="cfp-count" id="cfp-count">0 selected</span>
                    </div>
                    <div class="cfp-controls">
                        <button class="cfp-btn cfp-settings" id="cfp-settings" title="Settings">⚙️</button>
                        <button class="cfp-btn cfp-minimize" id="cfp-minimize">−</button>
                        <button class="cfp-btn cfp-close" id="cfp-close">×</button>
                    </div>
                </div>
                <div class="cfp-body" id="cfp-body">
                    <div class="cfp-info" id="cfp-info">
                        ${this.getInfoText()}
                    </div>
                    <div class="cfp-actions">
                        <button class="cfp-btn cfp-select-all" id="cfp-select-all">Select Visible</button>
                        <button class="cfp-btn cfp-clear" id="cfp-clear">Clear All</button>
                        <button class="cfp-btn cfp-unfollow" id="cfp-unfollow" disabled>Unfollow Selected</button>
                    </div>
                    <div class="cfp-status" id="cfp-status">Ready</div>
                </div>
                <div class="cfp-settings-panel" id="cfp-settings-panel" style="display: none;">
                    <div class="cfp-settings-header">
                        <h3>⚙️ Timing Settings</h3>
                        <p>Adjust timing values to control the tool's speed and behavior</p>
                    </div>
                    <div class="cfp-settings-grid">
                        <div class="cfp-setting">
                            <label>Unfollow Delay (ms):</label>
                            <input type="number" id="UNFOLLOW_DELAY" min="500" max="10000" step="100">
                            <small>Delay between each unfollow (most important setting)</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Confirmation Timeout (ms):</label>
                            <input type="number" id="CONFIRMATION_TIMEOUT" min="1000" max="10000" step="100">
                            <small>How long to wait for confirmation dialog</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Cell Scroll Wait (ms):</label>
                            <input type="number" id="CELL_SCROLL_WAIT" min="50" max="1000" step="50">
                            <small>Wait after scrolling cell into view</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Scan Delay (ms):</label>
                            <input type="number" id="SCAN_DELAY" min="100" max="2000" step="100">
                            <small>Delay before scanning for new users</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Confirmation Close Wait (ms):</label>
                            <input type="number" id="CONFIRMATION_CLOSE_WAIT" min="100" max="2000" step="100">
                            <small>Wait after clicking confirmation button</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Post Unfollow Wait (ms):</label>
                            <input type="number" id="POST_UNFOLLOW_WAIT" min="100" max="2000" step="100">
                            <small>Wait after unfollow completion</small>
                        </div>
                        <div class="cfp-setting">
                            <label>Element Check Interval (ms):</label>
                            <input type="number" id="ELEMENT_CHECK_INTERVAL" min="50" max="500" step="25">
                            <small>How often to check for elements</small>
                        </div>
                    </div>
                    <div class="cfp-settings-actions">
                        <button class="cfp-btn cfp-save-settings" id="cfp-save-settings">Save Settings</button>
                        <button class="cfp-btn cfp-reset-settings" id="cfp-reset-settings">Reset to Defaults</button>
                        <button class="cfp-btn cfp-close-settings" id="cfp-close-settings">Close</button>
                    </div>
                </div>
            `;

            document.body.appendChild(panel);
            this.bindPanelEvents();
            this.makePanelDraggable();
        }

        bindPanelEvents() {
            // Close button
            document.getElementById('cfp-close').addEventListener('click', () => {
                document.getElementById('condomx-followers-panel').remove();
            });

            // Minimize/maximize button
            document.getElementById('cfp-minimize').addEventListener('click', () => {
                this.toggleMinimize();
            });

            // Select all visible users
            document.getElementById('cfp-select-all').addEventListener('click', () => {
                this.selectAllVisible();
            });

            // Clear all selections
            document.getElementById('cfp-clear').addEventListener('click', () => {
                this.clearAllSelections();
            });

            // Unfollow selected users
            document.getElementById('cfp-unfollow').addEventListener('click', () => {
                this.unfollowSelected();
            });

            // Settings button
            document.getElementById('cfp-settings').addEventListener('click', () => {
                this.toggleSettings();
            });

            // Settings panel buttons
            document.getElementById('cfp-save-settings').addEventListener('click', () => {
                this.saveSettings();
            });

            document.getElementById('cfp-reset-settings').addEventListener('click', () => {
                this.resetSettings();
            });

            document.getElementById('cfp-close-settings').addEventListener('click', () => {
                this.toggleSettings();
            });
        }

        makePanelDraggable() {
            const panel = document.getElementById('condomx-followers-panel');
            const header = document.getElementById('cfp-header');
            
            let isDragging = false;
            let currentX, currentY, initialX, initialY;
            let xOffset = 0, yOffset = 0;

            header.addEventListener('mousedown', (e) => {
                // Don't drag when clicking buttons
                if (e.target.closest('.cfp-btn')) return;
                
                isDragging = true;
                initialX = e.clientX - xOffset;
                initialY = e.clientY - yOffset;
                
                header.style.cursor = 'grabbing';
                document.body.style.userSelect = 'none';
            });

            document.addEventListener('mousemove', (e) => {
                if (isDragging) {
                    e.preventDefault();
                    currentX = e.clientX - initialX;
                    currentY = e.clientY - initialY;
                    
                    xOffset = currentX;
                    yOffset = currentY;
                    
                    // Keep panel within viewport
                    const rect = panel.getBoundingClientRect();
                    const maxX = window.innerWidth - rect.width;
                    const maxY = window.innerHeight - rect.height;
                    
                    xOffset = Math.max(0, Math.min(maxX, xOffset));
                    yOffset = Math.max(0, Math.min(maxY, yOffset));
                    
                    panel.style.transform = `translate(${xOffset}px, ${yOffset}px)`;
                }
            });

            document.addEventListener('mouseup', () => {
                if (isDragging) {
                    isDragging = false;
                    header.style.cursor = 'grab';
                    document.body.style.userSelect = '';
                }
            });
        }

        toggleMinimize() {
            const body = document.getElementById('cfp-body');
            const minimizeBtn = document.getElementById('cfp-minimize');
            
            this.isMinimized = !this.isMinimized;
            
            if (this.isMinimized) {
                body.style.display = 'none';
                minimizeBtn.textContent = '+';
            } else {
                body.style.display = 'block';
                minimizeBtn.textContent = '−';
            }
        }

        setupObservers() {
            // Observe DOM changes to detect new user elements
            this.mutationObserver = new MutationObserver((mutations) => {
                let shouldScan = false;
                
                mutations.forEach(mutation => {
                    mutation.addedNodes.forEach(node => {
                        if (node.nodeType === 1 && (
                            node.matches?.('[data-testid="UserCell"]') ||
                            node.querySelector?.('[data-testid="UserCell"]')
                        )) {
                            shouldScan = true;
                        }
                    });
                });
                
                if (shouldScan) {
                    this.debouncedScan();
                }
            });

            this.mutationObserver.observe(document.body, {
                childList: true,
                subtree: true
            });

            // Also scan on scroll (debounced)
            window.addEventListener('scroll', () => {
                this.debouncedScan();
            }, { passive: true });
        }

        debouncedScan() {
            clearTimeout(this.scanTimeout);
            this.scanTimeout = setTimeout(() => {
                this.scanForUsers();
            }, this.SCAN_DELAY);
        }

        scanForUsers() {
            // Get all UserCells on the page, we'll filter out sidebar ones later
            const userCells = document.querySelectorAll('[data-testid="UserCell"]');
            let newUsersFound = 0;
            
            userCells.forEach(cell => {
                const userHandle = this.extractUserHandle(cell);
                if (!userHandle || this.processedUsers.has(userHandle)) return;
                
                // Skip cells that are in the sidebar "Who to follow" section
                const whoToFollowSection = cell.closest('[aria-label*="Who to follow"], complementary');
                if (whoToFollowSection) {
                    console.log(`CondomX: Skipping @${userHandle} - in sidebar "Who to follow"`);
                    return;
                }
                
                // For followers pages, skip users who follow you back (have "Follows you" badge)
                if (this.pageType.includes('Followers') && this.hasFollowsYouBadge(cell)) {
                    console.log(`CondomX: Skipping @${userHandle} - follows you back`);
                    return;
                }
                
                // Only add checkbox to users you're currently following (have "Following" button)
                if (!this.hasFollowingButton(cell)) {
                    console.log(`CondomX: Skipping @${userHandle} - not currently following (has Follow button)`);
                    return;
                }
                
                this.processedUsers.add(userHandle);
                this.userElements.set(userHandle, cell);
                this.addCheckboxToUser(cell, userHandle);
                newUsersFound++;
                console.log(`CondomX: Added checkbox for @${userHandle}`);
            });

            if (newUsersFound > 0) {
                console.log(`CondomX: Added checkboxes to ${newUsersFound} new users`);
            }
        }

        extractUserHandle(cell) {
            // Try to find the username/handle from the cell
            const links = cell.querySelectorAll('a[href^="/"]');
            for (const link of links) {
                const href = link.getAttribute('href');
                const match = href.match(/^\/([^\/]+)$/);
                if (match && !href.includes('/status/') && !href.includes('/photo/')) {
                    return match[1];
                }
            }
            
            // Fallback: look for @username in text
            const spans = cell.querySelectorAll('span');
            for (const span of spans) {
                const text = span.textContent.trim();
                if (text.startsWith('@') && text.length > 1) {
                    return text.slice(1);
                }
            }
            
            return null;
        }

        hasFollowsYouBadge(cell) {
            // Use both approaches: text search and specific element detection
            
            // Method 1: Look for the specific follows indicator element (like mass-unfollow extension)
            const followsYouIndicator = cell.querySelector('[data-testid="userFollowIndicator"]');
            if (followsYouIndicator) {
                return true;
            }
            
            // Method 2: Text-based fallback for different languages
            const text = cell.textContent.toLowerCase();
            return text.includes('follows you') || text.includes('følger dig') || text.includes('te sigue');
        }
        
        hasFollowingButton(cell) {
            // Check if this user has a "Following" button (meaning you're currently following them)
            const buttons = cell.querySelectorAll('button');
            for (const btn of buttons) {
                const text = btn.textContent.trim().toLowerCase();
                const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
                
                if (text === 'following' || ariaLabel.includes('following')) {
                    return true;
                }
            }
            
            // Also check for data-testid pattern
            const unfollowBtn = cell.querySelector('button[data-testid*="-unfollow"]');
            return !!unfollowBtn;
        }

        addCheckboxToUser(cell, userHandle) {
            // Don't add checkbox if already exists
            if (cell.querySelector('.cfp-checkbox')) return;
            
            const checkbox = document.createElement('div');
            checkbox.className = 'cfp-checkbox-container';
            checkbox.innerHTML = `
                <input type="checkbox" class="cfp-checkbox" id="cfp-cb-${userHandle}" data-handle="${userHandle}">
                <label for="cfp-cb-${userHandle}" class="cfp-checkbox-label"></label>
            `;
            
            // Position checkbox in bottom-right corner to avoid blocking profile clicks
            cell.style.position = 'relative';
            cell.appendChild(checkbox);
            
            // Bind checkbox change event
            const checkboxInput = checkbox.querySelector('.cfp-checkbox');
            checkboxInput.addEventListener('change', (e) => {
                if (e.target.checked) {
                    this.selectedUsers.add(userHandle);
                } else {
                    this.selectedUsers.delete(userHandle);
                }
                this.updateUI();
            });
            
            // Add keyboard modifier support for better UX
            this.addModifierClickSupport(cell, userHandle, checkboxInput);
        }

        selectAllVisible() {
            const checkboxes = document.querySelectorAll('.cfp-checkbox');
            checkboxes.forEach(cb => {
                if (!cb.checked) {
                    cb.checked = true;
                    this.selectedUsers.add(cb.dataset.handle);
                }
            });
            this.updateUI();
        }

        clearAllSelections() {
            const checkboxes = document.querySelectorAll('.cfp-checkbox');
            checkboxes.forEach(cb => {
                cb.checked = false;
            });
            this.selectedUsers.clear();
            this.updateUI();
        }

        updateUI() {
            const count = this.selectedUsers.size;
            const countElement = document.getElementById('cfp-count');
            const unfollowBtn = document.getElementById('cfp-unfollow');
            
            if (countElement) {
                countElement.textContent = `${count} selected`;
            }
            
            if (unfollowBtn) {
                unfollowBtn.disabled = count === 0 || this.isUnfollowing;
                unfollowBtn.textContent = this.isUnfollowing ? 'Unfollowing...' : `Unfollow Selected (${count})`;
            }
        }

        async unfollowSelected() {
            if (this.selectedUsers.size === 0 || this.isUnfollowing) return;
            
            const userHandles = Array.from(this.selectedUsers);
            this.isUnfollowing = true;
            this.updateUI();
            
            const statusElement = document.getElementById('cfp-status');
            let successCount = 0;
            let failureCount = 0;
            
            for (let i = 0; i < userHandles.length; i++) {
                const handle = userHandles[i];
                statusElement.textContent = `Unfollowing ${i + 1}/${userHandles.length}: @${handle}`;
                
                try {
                    await this.unfollowUser(handle);
                    successCount++;
                    
                    // Remove from selection and uncheck
                    this.selectedUsers.delete(handle);
                    const checkbox = document.querySelector(`.cfp-checkbox[data-handle="${handle}"]`);
                    if (checkbox) {
                        checkbox.checked = false;
                        checkbox.disabled = true; // Disable the checkbox only
                        
                        // Add subtle visual feedback without disabling interaction
                        const userCell = checkbox.closest('[data-testid="UserCell"]');
                        if (userCell) {
                            userCell.style.opacity = '0.7';
                            userCell.style.filter = 'grayscale(30%)';
                            
                            // Add a small "✓ Unfollowed" indicator
                            if (!userCell.querySelector('.cfp-unfollowed-indicator')) {
                                const indicator = document.createElement('div');
                                indicator.className = 'cfp-unfollowed-indicator';
                                indicator.innerHTML = '✓ Unfollowed';
                                indicator.style.cssText = `
                                    position: absolute;
                                    top: 8px;
                                    left: 8px;
                                    background: #10b981;
                                    color: white;
                                    padding: 2px 6px;
                                    border-radius: 4px;
                                    font-size: 11px;
                                    font-weight: 600;
                                    z-index: 10;
                                    pointer-events: none;
                                `;
                                userCell.style.position = 'relative';
                                userCell.appendChild(indicator);
                            }
                        }
                    }
                    
                } catch (error) {
                    console.error(`Failed to unfollow @${handle}:`, error);
                    failureCount++;
                }
                
                // Longer delay between unfollows to avoid rate limiting and be more gentle
                if (i < userHandles.length - 1) {
                    await this.sleep(this.UNFOLLOW_DELAY);
                }
            }
            
            this.isUnfollowing = false;
            statusElement.textContent = `Complete: ${successCount} unfollowed, ${failureCount} failed`;
            this.updateUI();
            
            // Clear status after a few seconds
            setTimeout(() => {
                statusElement.textContent = 'Ready';
            }, 3000);
        }

        async unfollowUser(handle) {
            const userCell = this.userElements.get(handle);
            if (!userCell) {
                throw new Error('User cell not found');
            }
            
            console.log(`🔄 Attempting to unfollow @${handle}`);
            
            // Ensure the cell and its buttons are properly visible (inspired by mass-unfollow)
            try { 
                userCell.scrollIntoView({ 
                    behavior: 'smooth', // Use smooth scrolling like mass-unfollow extension
                    block: 'center',
                    inline: 'center'
                }); 
            } catch {}
            await this.sleep(this.CELL_SCROLL_WAIT);
            
            // Find and click the Following/Unfollow button
            let followButton = this.findFollowButton(userCell, handle);
            if (!followButton) {
                // Debug: log what buttons we found instead
                const allButtons = userCell.querySelectorAll('button, div[role="button"]');
                console.warn(`❌ No Following button found for @${handle}. Found ${allButtons.length} buttons:`);
                allButtons.forEach((btn, i) => {
                    const text = btn.textContent.trim();
                    const ariaLabel = btn.getAttribute('aria-label') || '';
                    console.log(`  Button ${i}: "${text}" (aria: "${ariaLabel}") (visible: ${this.isButtonVisible(btn)})`);
                });
                
                // Try one more time to find any button that looks like it could work
                const anyFollowButton = Array.from(allButtons).find(btn => {
                    const text = btn.textContent.trim().toLowerCase();
                    return text.includes('follow') && this.isButtonVisible(btn);
                });
                
                if (anyFollowButton) {
                    console.log(`🔄 Found fallback button for @${handle}: "${anyFollowButton.textContent.trim()}"`); 
                    followButton = anyFollowButton; // Use the fallback button
                } else {
                    throw new Error('Follow button not found');
                }
            }
            
            console.log(`✅ Found Following button for @${handle}, clicking...`);
            
            // Click the button
            followButton.click();
            
            // Wait for confirmation dialog and auto-confirm
            console.log(`⏳ Waiting for confirmation dialog for @${handle}`);
            await this.waitAndConfirmUnfollow();
            
            // Wait a bit to ensure the action completed
            await this.sleep(this.POST_UNFOLLOW_WAIT);
            
            console.log(`✅ Successfully unfollowed @${handle}`);
        }

        findFollowButton(cell, userHandle = null) {
            // Try to re-find the cell if it seems stale
            if (userHandle && (!cell.isConnected || !cell.parentNode)) {
                console.log(`Cell for @${userHandle} seems stale, searching for fresh cell...`);
                const freshCells = document.querySelectorAll('[data-testid="UserCell"]');
                for (const freshCell of freshCells) {
                    const freshHandle = this.extractUserHandle(freshCell);
                    if (freshHandle === userHandle) {
                        cell = freshCell;
                        this.userElements.set(userHandle, freshCell); // Update cached reference
                        console.log(`Found fresh cell for @${userHandle}`);
                        break;
                    }
                }
            }
            
            // Priority 1: Use the proven approach - buttons ending with '-unfollow'
            const unfollowBtn = cell.querySelector('button[data-testid$="-unfollow"]');
            if (unfollowBtn) {
                // Force button to be visible by scrolling it into view
                this.ensureButtonVisible(unfollowBtn);
                if (this.isButtonVisible(unfollowBtn)) {
                    return unfollowBtn;
                }
            }
            
            // Priority 2: Look for buttons with 'unfollow' anywhere in data-testid  
            const altUnfollowBtn = cell.querySelector('button[data-testid*="-unfollow"]');
            if (altUnfollowBtn) {
                this.ensureButtonVisible(altUnfollowBtn);
                if (this.isButtonVisible(altUnfollowBtn)) {
                    return altUnfollowBtn;
                }
            }
            
            // Priority 3: Look for actual button elements with "Following" text
            const buttons = cell.querySelectorAll('button');
            for (const btn of buttons) {
                const text = btn.textContent.trim().toLowerCase();
                const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
                
                if (text === 'following' || ariaLabel.includes('following')) {
                    this.ensureButtonVisible(btn);
                    if (this.isButtonVisible(btn)) {
                        return btn;
                    }
                }
            }
            
            // Priority 4: Look for any button that might have changed to "Unfollow" already
            for (const btn of buttons) {
                const text = btn.textContent.trim().toLowerCase();
                const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
                
                if (text === 'unfollow' || ariaLabel.includes('unfollow')) {
                    this.ensureButtonVisible(btn);
                    if (this.isButtonVisible(btn)) {
                        return btn;
                    }
                }
            }
            
            return null;
        }
        
        ensureButtonVisible(button) {
            try {
                // Scroll the button into view to ensure it's properly rendered and visible
                button.scrollIntoView({ 
                    behavior: 'instant', 
                    block: 'center',
                    inline: 'center'
                });
            } catch (error) {
                console.warn('CondomX: Failed to scroll button into view:', error);
            }
        }
        
        isButtonVisible(button) {
            const rect = button.getBoundingClientRect();
            const style = window.getComputedStyle(button);
            
            return rect.width > 0 && 
                   rect.height > 0 && 
                   style.visibility !== 'hidden' &&
                   style.display !== 'none' &&
                   style.opacity !== '0' &&
                   rect.top >= 0 &&
                   rect.bottom <= window.innerHeight;
        }

        async waitAndConfirmUnfollow() {
            // Use the proven approach from mass-unfollow extension
            try {
                // Wait for the specific confirmation dialog with proper selector
                const confirmButton = await this.waitForElement(
                    () => document.querySelector('[data-testid="confirmationSheetDialog"] button[data-testid="confirmationSheetConfirm"]'),
                    this.CONFIRMATION_TIMEOUT
                );
                
                if (confirmButton) {
                    console.log('Found confirmationSheetConfirm button, clicking...');
                    confirmButton.click();
                    await this.sleep(this.CONFIRMATION_CLOSE_WAIT);
                    return;
                }
            } catch (error) {
                console.warn('Primary confirmation dialog not found:', error);
            }
            
            // Fallback 1: Look for any confirmation dialog
            try {
                const fallbackButton = await this.waitForElement(
                    () => {
                        // Look for dialog first
                        const dialog = document.querySelector('[role="alertdialog"], [role="dialog"]');
                        if (dialog) {
                            // Find Unfollow button within the dialog
                            const buttons = dialog.querySelectorAll('button');
                            return Array.from(buttons).find(btn => 
                                btn.textContent.trim().toLowerCase() === 'unfollow'
                            );
                        }
                        return null;
                    },
                    2000 // Shorter timeout for fallback
                );
                
                if (fallbackButton) {
                    console.log('Found fallback Unfollow confirmation button, clicking...');
                    fallbackButton.click();
                    await this.sleep(this.CONFIRMATION_CLOSE_WAIT);
                    return;
                }
            } catch (error) {
                console.warn('Fallback confirmation dialog not found:', error);
            }
            
            // Fallback 2: Legacy selector
            const legacyButton = document.querySelector('[data-testid="confirmationSheetConfirm"]');
            if (legacyButton) {
                console.log('Using legacy confirmation button');
                legacyButton.click();
                await this.sleep(this.CONFIRMATION_CLOSE_WAIT);
            } else {
                console.warn('No confirmation button found - unfollow may have failed');
            }
        }

        waitForElement(selector, timeout = this.CONFIRMATION_TIMEOUT) {
            return new Promise((resolve) => {
                const startTime = Date.now();
                
                const check = () => {
                    const element = typeof selector === 'function' ? selector() : document.querySelector(selector);
                    
                    if (element) {
                        resolve(element);
                    } else if (Date.now() - startTime >= timeout) {
                        resolve(null);
                    } else {
                        setTimeout(check, this.ELEMENT_CHECK_INTERVAL);
                    }
                };
                
                check();
            });
        }

        destroy() {
            try { if (this.mutationObserver) this.mutationObserver.disconnect(); } catch {}
            try { clearTimeout(this.scanTimeout); } catch {}
            const panel = document.getElementById('condomx-followers-panel');
            if (panel) panel.remove();
        }

        sleep(ms) {
            return new Promise(resolve => setTimeout(resolve, ms));
        }

        // ===== SETTINGS MANAGEMENT =====
        loadSettings() {
            try {
                const saved = localStorage.getItem('condomx-followers-unfollow-settings');
                const settings = saved ? JSON.parse(saved) : {};
                
                // Apply settings or use defaults
                Object.keys(this.DEFAULT_SETTINGS).forEach(key => {
                    this[key] = settings[key] !== undefined ? settings[key] : this.DEFAULT_SETTINGS[key];
                });
                
                console.log('CondomX: Loaded settings', settings);
            } catch (error) {
                console.warn('CondomX: Failed to load settings, using defaults', error);
                // Use defaults if loading fails
                Object.keys(this.DEFAULT_SETTINGS).forEach(key => {
                    this[key] = this.DEFAULT_SETTINGS[key];
                });
            }
        }

        saveSettings() {
            try {
                const settings = {};
                Object.keys(this.DEFAULT_SETTINGS).forEach(key => {
                    const input = document.getElementById(key);
                    if (input) {
                        const value = parseInt(input.value);
                        if (!isNaN(value) && value > 0) {
                            settings[key] = value;
                            this[key] = value; // Update instance properties
                        }
                    }
                });
                
                localStorage.setItem('condomx-followers-unfollow-settings', JSON.stringify(settings));
                console.log('CondomX: Settings saved', settings);
                
                // Show success feedback
                const saveBtn = document.getElementById('cfp-save-settings');
                const originalText = saveBtn.textContent;
                saveBtn.textContent = '✓ Saved!';
                saveBtn.style.background = '#10b981';
                
                setTimeout(() => {
                    saveBtn.textContent = originalText;
                    saveBtn.style.background = '';
                }, 1500);
                
            } catch (error) {
                console.error('CondomX: Failed to save settings', error);
                alert('Failed to save settings. Please try again.');
            }
        }

        resetSettings() {
            if (confirm('Reset all timing settings to default values?')) {
                try {
                    // Clear saved settings
                    localStorage.removeItem('condomx-followers-unfollow-settings');
                    
                    // Reset instance properties to defaults
                    Object.keys(this.DEFAULT_SETTINGS).forEach(key => {
                        this[key] = this.DEFAULT_SETTINGS[key];
                    });
                    
                    // Update UI inputs
                    this.populateSettingsInputs();
                    
                    console.log('CondomX: Settings reset to defaults');
                    
                    // Show success feedback
                    const resetBtn = document.getElementById('cfp-reset-settings');
                    const originalText = resetBtn.textContent;
                    resetBtn.textContent = '✓ Reset!';
                    resetBtn.style.background = '#10b981';
                    
                    setTimeout(() => {
                        resetBtn.textContent = originalText;
                        resetBtn.style.background = '';
                    }, 1500);
                    
                } catch (error) {
                    console.error('CondomX: Failed to reset settings', error);
                    alert('Failed to reset settings. Please try again.');
                }
            }
        }

        toggleSettings() {
            const settingsPanel = document.getElementById('cfp-settings-panel');
            const mainBody = document.getElementById('cfp-body');
            
            if (settingsPanel.style.display === 'none') {
                // Show settings, hide main panel
                mainBody.style.display = 'none';
                settingsPanel.style.display = 'block';
                this.populateSettingsInputs();
            } else {
                // Hide settings, show main panel
                settingsPanel.style.display = 'none';
                mainBody.style.display = 'block';
            }
        }

        populateSettingsInputs() {
            Object.keys(this.DEFAULT_SETTINGS).forEach(key => {
                const input = document.getElementById(key);
                if (input) {
                    input.value = this[key];
                }
            });
        }

        addModifierClickSupport(cell, userHandle, checkboxInput) {
            // Track last selected for range selection
            if (!this.lastSelectedHandle) this.lastSelectedHandle = null;
            
            // Add click listener to the entire cell for modifier key support
            cell.addEventListener('click', (e) => {
                // Only handle clicks with modifier keys
                if (!e.altKey && !e.metaKey && !e.shiftKey) return;
                
                // Prevent default behavior (like navigation)
                e.preventDefault();
                e.stopPropagation();
                
                if (e.shiftKey && this.lastSelectedHandle) {
                    // Range selection with Shift key
                    this.selectRange(this.lastSelectedHandle, userHandle);
                } else if (e.altKey || e.metaKey) {
                    // Single toggle with Option/Cmd key (Mac)
                    this.toggleUserSelection(userHandle, checkboxInput);
                    this.lastSelectedHandle = userHandle;
                }
            });
        }

        toggleUserSelection(userHandle, checkboxInput) {
            const isSelected = this.selectedUsers.has(userHandle);
            
            if (isSelected) {
                this.selectedUsers.delete(userHandle);
                checkboxInput.checked = false;
            } else {
                this.selectedUsers.add(userHandle);
                checkboxInput.checked = true;
            }
            
            this.updateUI();
            
            // Visual feedback
            const cell = checkboxInput.closest('[data-testid="UserCell"]');
            if (cell) {
                cell.style.backgroundColor = isSelected ? '' : 'rgba(29, 155, 240, 0.1)';
                setTimeout(() => {
                    cell.style.backgroundColor = '';
                }, 200);
            }
        }

        selectRange(startHandle, endHandle) {
            // Get all current user handles in DOM order
            const allCells = Array.from(document.querySelectorAll('[data-testid="UserCell"]'));
            const allHandles = allCells
                .map(cell => this.extractUserHandle(cell))
                .filter(handle => handle && this.userElements.has(handle));
                
            const startIndex = allHandles.indexOf(startHandle);
            const endIndex = allHandles.indexOf(endHandle);
            
            if (startIndex === -1 || endIndex === -1) return;
            
            // Select range (inclusive)
            const minIndex = Math.min(startIndex, endIndex);
            const maxIndex = Math.max(startIndex, endIndex);
            
            for (let i = minIndex; i <= maxIndex; i++) {
                const handle = allHandles[i];
                if (handle) {
                    this.selectedUsers.add(handle);
                    const checkbox = document.querySelector(`.cfp-checkbox[data-handle="${handle}"]`);
                    if (checkbox) checkbox.checked = true;
                }
            }
            
            this.updateUI();
            
            // Visual feedback for range
            const selectedCells = allHandles.slice(minIndex, maxIndex + 1)
                .map(handle => document.querySelector(`.cfp-checkbox[data-handle="${handle}"]`))
                .filter(cb => cb)
                .map(cb => cb.closest('[data-testid="UserCell"]'))
                .filter(cell => cell);
                
            selectedCells.forEach(cell => {
                cell.style.backgroundColor = 'rgba(29, 155, 240, 0.15)';
                setTimeout(() => {
                    cell.style.backgroundColor = '';
                }, 300);
            });
        }
    }

    // Simple lifecycle manager to support SPA navigation
    function tryInit() {
        if (isTargetPage()) {
            if (!window.__condomxFollowersTool) {
                window.__condomxFollowersTool = new TwitterFollowersBulkUnfollow();
            }
        } else {
            if (window.__condomxFollowersTool) {
                try { window.__condomxFollowersTool.destroy(); } catch {}
                window.__condomxFollowersTool = null;
            }
        }
    }

    // Patch history methods to detect SPA route changes
    (function patchHistory() {
        const push = history.pushState;
        const rep = history.replaceState;
        history.pushState = function() { const r = push.apply(this, arguments); window.dispatchEvent(new Event('condomx-url-change')); return r; };
        history.replaceState = function() { const r = rep.apply(this, arguments); window.dispatchEvent(new Event('condomx-url-change')); return r; };
    })();

    window.addEventListener('popstate', tryInit);
    window.addEventListener('condomx-url-change', tryInit);
    window.addEventListener('hashchange', tryInit);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryInit);
    } else {
        tryInit();
    }

})();
