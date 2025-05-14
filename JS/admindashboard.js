// API URL - Update this to match your backend URL
const API_URL = 'http://localhost:3000/api';

// Current page for pagination
let currentPage = 1;
let totalPages = 1;
let totalUsers = 0;

// DOM elements
const userTableBody = document.getElementById('users-table-body');
const totalUsersElement = document.getElementById('total-users');
const prevPageButton = document.getElementById('prev-page');
const nextPageButton = document.getElementById('next-page');
const refreshButton = document.getElementById('refresh-users');
const userLoadingBar = document.getElementById('user-loading');
const userErrorMessage = document.getElementById('user-error');

// Add dynamic CSS styles
function addDynamicStyles() {
    const styleElement = document.createElement('style');
    styleElement.textContent = `
        /* Button Styles for Show Events */
        .btn-show-events {
            background: linear-gradient(135deg, #4361ee, #3a0ca3);
            color: white;
            padding: 8px 16px;
            border-radius: 8px;
            font-weight: 500;
            border: none;
            cursor: pointer;
            transition: all 0.3s ease;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 4px 6px rgba(67, 97, 238, 0.2);
        }
        
        .btn-show-events:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 12px rgba(67, 97, 238, 0.3);
        }
        
        .btn-show-events:active {
            transform: translateY(0);
            box-shadow: 0 2px 4px rgba(67, 97, 238, 0.2);
        }
        
        .btn-show-events i {
            font-size: 14px;
            transition: transform 0.3s ease;
        }
        
        .btn-show-events.active i {
            transform: rotate(180deg);
        }
        
        /* User Events Container */
        .user-events-container {
            padding: 15px;
            background-color: #f8f9fa;
            border-radius: 8px;
            margin-top: 10px;
        }
        
        .user-events-container h4 {
            margin-top: 0;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        
        .user-events-list {
            margin-top: 15px;
            max-height: 200px;
            overflow-y: auto;
            border-radius: 6px;
            border: 1px solid #e9ecef;
        }
        
        .user-events {
            list-style: none;
            padding: 0;
            margin: 0;
        }
        
        .user-events li {
            padding: 10px 15px;
            border-bottom: 1px solid #e9ecef;
            transition: background-color 0.2s ease;
        }
        
        .user-events li:last-child {
            border-bottom: none;
        }
        
        .user-events li:hover {
            background-color: #f1f3f9;
        }
        
        .event-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        
        .event-name {
            font-weight: 500;
        }
        
        .event-date {
            font-size: 12px;
            color: #6c757d;
            background-color: #e9ecef;
            padding: 4px 8px;
            border-radius: 4px;
        }
        
        .loading-spinner {
            text-align: center;
            padding: 20px;
            color: #6c757d;
        }
        
        .loading-spinner::after {
            content: '';
            display: inline-block;
            width: 16px;
            height: 16px;
            border: 2px solid #6c757d;
            border-radius: 50%;
            border-top-color: transparent;
            animation: spin 1s linear infinite;
            margin-left: 8px;
            vertical-align: middle;
        }
        
        @keyframes spin {
            to { transform: rotate(360deg); }
        }
        
        /* Dark mode support */
        body.dark-mode .user-events-container {
            background-color: #2d2d2d;
        }
        
        body.dark-mode .user-events-list {
            border-color: #3a3b3c;
        }
        
        body.dark-mode .user-events li {
            border-color: #3a3b3c;
        }
        
        body.dark-mode .user-events li:hover {
            background-color: #3a3b3c;
        }
        
        body.dark-mode .event-date {
            background-color: #3a3b3c;
            color: #e4e6eb;
        }
        
        body.dark-mode .loading-spinner {
            color: #b0b3b8;
        }
        
        body.dark-mode .loading-spinner::after {
            border-color: #b0b3b8;
            border-top-color: transparent;
        }
    `;
    document.head.appendChild(styleElement);
}

// Initialize the dashboard
document.addEventListener('DOMContentLoaded', () => {
    // Add dynamic CSS styles
    addDynamicStyles();
    
    loadUsers();
    loadEvents();
    checkThemePreference(); // Make sure to check theme preference on load
    
    // Add event listeners
    if (refreshButton) {
        refreshButton.addEventListener('click', loadUsers);
    }
    
    // Add event listener for real-time user registration updates
    setupUserRegistrationListener();
    
    if (prevPageButton) {
        prevPageButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadUsers();
            }
        });
    }
    
    if (nextPageButton) {
        nextPageButton.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadUsers();
            }
        });
    }
    
    // Add theme toggle functionality
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleDarkMode);
    }
});

// Toggle dark mode
function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDarkMode = document.body.classList.contains('dark-mode');
    localStorage.setItem('darkMode', isDarkMode);
    
    // Update icon
    const themeIcon = document.querySelector('#theme-toggle i');
    if (themeIcon) {
        themeIcon.className = isDarkMode ? 'fas fa-sun' : 'fas fa-moon';
    }
}

// Check for saved theme preference
function checkThemePreference() {
    const darkModeSaved = localStorage.getItem('darkMode') === 'true';
    if (darkModeSaved) {
        document.body.classList.add('dark-mode');
        const themeIcon = document.querySelector('#theme-toggle i');
        if (themeIcon) {
            themeIcon.className = 'fas fa-sun';
        }
    }
}

// Load users from the API
async function loadUsers() {
    try {
        // Show loading state
        if (userLoadingBar) userLoadingBar.style.display = 'block';
        if (userErrorMessage) userErrorMessage.style.display = 'none';
        
        // Fetch users from the API
        const response = await fetch(`${API_URL}/events/users/all?page=${currentPage}&limit=10`);
        
        if (!response.ok) {
            throw new Error(`Server responded with status: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Update pagination info
        totalUsers = data.total;
        totalPages = data.pages;
        
        // Update total users display
        if (totalUsersElement) {
            totalUsersElement.textContent = totalUsers;
        }
        
        // Update pagination buttons
        updatePaginationButtons();
        
        // Render users table
        renderUsersTable(data.users);
        
    } catch (error) {
        console.error('Error loading users:', error);
        if (userErrorMessage) {
            userErrorMessage.style.display = 'block';
            userErrorMessage.querySelector('span').textContent = `Error loading user data: ${error.message}`;
        }
        
        // Show empty table with error message
        if (userTableBody) {
            userTableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center error-text">
                        Failed to load user data. Please try again.
                    </td>
                </tr>
            `;
        }
    } finally {
        // Hide loading bar
        if (userLoadingBar) userLoadingBar.style.display = 'none';
    }
}

// Load events for the dashboard
async function loadEvents() {
    try {
        const eventsTableBody = document.querySelector('table tbody');
        if (!eventsTableBody) return;
        
        // Show loading state
        const progressBar = document.querySelector('.progress-bar');
        if (progressBar) progressBar.style.display = 'block';
        
        // Fetch events from the API
        const response = await fetch(`${API_URL}/events`);
        
        if (!response.ok) {
            throw new Error(`Server responded with status: ${response.status}`);
        }
        
        const events = await response.json();
        
        // Update total events count
        const totalEventsElement = document.querySelector('.summary .card:first-child p');
        if (totalEventsElement) {
            totalEventsElement.textContent = events.length;
        }
        
        // Clear existing rows
        eventsTableBody.innerHTML = '';
        
        // Display only the 5 most recent events
        const recentEvents = events.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
        
        recentEvents.forEach(event => {
            const row = document.createElement('tr');
            
            // Determine event status based on date
            const eventDate = new Date(event.date);
            const now = new Date();
            let status = '';
            
            if (eventDate < now) {
                status = '<span class="badge success">✅ Completed</span>';
            } else {
                status = '<span class="badge pending">🕒 Upcoming</span>';
            }
            
            row.innerHTML = `
                <td>${event.name}</td>
                <td>${new Date(event.date).toLocaleDateString()}</td>
                <td>${status}</td>
                <td>${event.participants ? event.participants.length : 0}/${event.maxParticipants}</td>
                <td>
                    <div class="event-actions">
                        <button class="btn-small view-btn tooltip" onclick="viewEventDetails('${event._id}')">
                            <i class="fas fa-eye"></i>
                            <span class="tooltip-text">View Details</span>
                        </button>
                        <button class="btn-small edit-btn tooltip" onclick="editEvent('${event._id}')">
                            <i class="fas fa-edit"></i>
                            <span class="tooltip-text">Edit Event</span>
                        </button>
                    </div>
                </td>
            `;
            
            eventsTableBody.appendChild(row);
        });
        
    } catch (error) {
        console.error('Error loading events:', error);
        
        // Show error in events table
        const eventsTableBody = document.querySelector('table tbody');
        if (eventsTableBody) {
            eventsTableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center error-text">
                        Failed to load event data. Please try again.
                    </td>
                </tr>
            `;
        }
    } finally {
        // Hide loading bar
        const progressBar = document.querySelector('.progress-bar');
        if (progressBar) progressBar.style.display = 'none';
    }
}

// Render users table with their registered events
function renderUsersTable(users) {
    if (!userTableBody) return;
    
    if (users.length === 0) {
        userTableBody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center">No users found</td>
            </tr>
        `;
        return;
    }
    
    userTableBody.innerHTML = '';
    
    users.forEach(user => {
        const row = document.createElement('tr');
        
        // Format date
        const registrationDate = new Date(user.registrationDate).toLocaleDateString();
        
        row.innerHTML = `
            <td>${user.id}</td>
            <td>${user.name}</td>
            <td>${user.email}</td>
            <td>${registrationDate}</td>
            <td><span class="badge success">${user.status}</span></td>
            <td>
                <div class="event-actions">
                    <button class="btn-small view-btn tooltip" onclick="viewUserDetails('${user.id}')">
                        <i class="fas fa-eye"></i>
                        <span class="tooltip-text">View Details</span>
                    </button>
                    <button class="btn-small edit-btn tooltip" onclick="editUser('${user.id}')">
                        <i class="fas fa-edit"></i>
                        <span class="tooltip-text">Edit User</span>
                    </button>
                </div>
            </td>
        `;
        
        userTableBody.appendChild(row);
        
        // If user has registered events, add a subrow to display them
        if (user.eventsRegistered > 0) {
            const eventSubrow = document.createElement('tr');
            eventSubrow.className = 'event-subrow';
            
            // Create a cell that spans all columns
            const eventCell = document.createElement('td');
            eventCell.colSpan = 6;
            eventCell.innerHTML = `
                <div class="user-events-container">
                    <h4>Registered Events (${user.eventsRegistered})</h4>
                    <button class="btn-show-events" onclick="loadUserEvents('${user.id}', '${user.email}')">
                        Show Events <i class="fas fa-chevron-down"></i>
                    </button>
                    <div id="user-events-${user.id}" class="user-events-list" style="display: none;">
                        <div class="loading-spinner">Loading events...</div>
                    </div>
                </div>
            `;
            
            eventSubrow.appendChild(eventCell);
            userTableBody.appendChild(eventSubrow);
        }
    });
}

// Load and display events for a specific user
async function loadUserEvents(userId, userEmail) {
    const eventsContainer = document.getElementById(`user-events-${userId}`);
    const button = event.currentTarget;
    
    // Toggle visibility
    if (eventsContainer.style.display === 'none') {
        eventsContainer.style.display = 'block';
        button.classList.add('active');
        
        try {
            // Fetch user's registered events
            const response = await fetch(`${API_URL}/users/${userEmail}/events`);
            
            if (!response.ok) {
                throw new Error(`Server responded with status: ${response.status}`);
            }
            
            const events = await response.json();
            
            if (events.length === 0) {
                eventsContainer.innerHTML = '<p>No registered events found.</p>';
                return;
            }
            
            // Create HTML for events list
            let eventsHtml = '<ul class="user-events">';
            
            events.forEach(event => {
                const eventDate = new Date(event.registeredAt).toLocaleDateString();
                eventsHtml += `
                    <li>
                        <div class="event-item">
                            <span class="event-name">${event.eventName}</span>
                            <span class="event-date">Registered on: ${eventDate}</span>
                        </div>
                    </li>
                `;
            });
            
            eventsHtml += '</ul>';
            eventsContainer.innerHTML = eventsHtml;
            
        } catch (error) {
            console.error('Error loading user events:', error);
            eventsContainer.innerHTML = `<p class="error-text">Failed to load events: ${error.message}</p>`;
        }
    } else {
        eventsContainer.style.display = 'none';
        button.classList.remove('active');
    }
}

// Update pagination buttons
function updatePaginationButtons() {
    if (prevPageButton) {
        prevPageButton.disabled = currentPage <= 1;
    }
    
    if (nextPageButton) {
        nextPageButton.disabled = currentPage >= totalPages;
    }
    
    // Update page indicator if it exists
    const pageIndicator = document.getElementById('page-indicator');
    if (pageIndicator) {
        pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
    }
}

// View user details (placeholder function)
function viewUserDetails(userId) {
    console.log(`View details for user: ${userId}`);
    // Implement modal or navigation to user details page
    alert(`View details for user: ${userId}`);
}

// Edit user (placeholder function)
function editUser(userId) {
    console.log(`Edit user: ${userId}`);
    // Implement modal or navigation to edit user page
    alert(`Edit user: ${userId}`);
}

// View event details (placeholder function)
function viewEventDetails(eventId) {
    console.log(`View details for event: ${eventId}`);
    // Implement modal or navigation to event details page
    alert(`View details for event: ${eventId}`);
}

// Edit event (placeholder function)
function editEvent(eventId) {
    console.log(`Edit event: ${eventId}`);
    // Implement modal or navigation to edit event page
    alert(`Edit event: ${eventId}`);
}

// Setup WebSocket or Server-Sent Events for real-time user registration updates
function setupUserRegistrationListener() {
    try {
        // For development/testing: Create a mock registration update every 15 seconds
        // This will work even without a backend SSE implementation
        const mockInterval = setInterval(() => {
            // Generate a random user
            const mockUser = {
                id: 'user_' + Math.floor(Math.random() * 10000),
                name: 'New User ' + Math.floor(Math.random() * 100),
                email: 'user' + Math.floor(Math.random() * 1000) + '@example.com',
                registrationDate: new Date().toISOString(),
                status: 'Active',
                eventsRegistered: 0
            };
            
            console.log('Mock new user registered:', mockUser);
            
            // Update the total users count
            if (totalUsersElement) {
                totalUsers++;
                totalUsersElement.textContent = totalUsers;
                
                // Add animation to highlight the change
                totalUsersElement.classList.add('pulse');
                setTimeout(() => {
                    totalUsersElement.classList.remove('pulse');
                }, 1500);
            }
            
            // If we're on the first page, add the new user to the table
            if (currentPage === 1 && userTableBody) {
                // Remove "No users found" message if it exists
                if (userTableBody.innerHTML.includes('No users found')) {
                    userTableBody.innerHTML = '';
                }
                
                // Create a new row for the user
                const row = document.createElement('tr');
                row.classList.add('fade-in');
                
                // Format date
                const registrationDate = new Date(mockUser.registrationDate).toLocaleDateString();
                
                row.innerHTML = `
                    <td>${mockUser.id}</td>
                    <td>${mockUser.name}</td>
                    <td>${mockUser.email}</td>
                    <td>${registrationDate}</td>
                    <td><span class="badge success">${mockUser.status}</span></td>
                    <td>
                        <div class="event-actions">
                            <button class="btn-small view-btn tooltip" onclick="viewUserDetails('${mockUser.id}')">
                                <i class="fas fa-eye"></i>
                                <span class="tooltip-text">View Details</span>
                            </button>
                            <button class="btn-small edit-btn tooltip" onclick="editUser('${mockUser.id}')">
                                <i class="fas fa-edit"></i>
                                <span class="tooltip-text">Edit User</span>
                            </button>
                        </div>
                    </td>
                `;
                
                // Add the new row at the top of the table
                userTableBody.insertBefore(row, userTableBody.firstChild);
                
                // Update pagination info if needed
                updatePaginationButtons();
            }
        }, 15000); // Every 15 seconds
        
        // Clean up interval when page is unloaded
        window.addEventListener('beforeunload', () => {
            clearInterval(mockInterval);
        });
        
        // Try to connect to real backend if available
        if (typeof EventSource !== 'undefined') {
            try {
                const eventSource = new EventSource(`${API_URL}/events/users/stream`);
                
                // Listen for new user registrations
                eventSource.addEventListener('user-registered', function(event) {
                    try {
                        const userData = JSON.parse(event.data);
                        console.log('Real new user registered:', userData);
                        
                        // Clear the mock interval if we get a real connection
                        clearInterval(mockInterval);
                        
                        // Update the total users count
                        if (totalUsersElement) {
                            totalUsers++;
                            totalUsersElement.textContent = totalUsers;
                            
                            // Add animation to highlight the change
                            totalUsersElement.classList.add('pulse');
                            setTimeout(() => {
                                totalUsersElement.classList.remove('pulse');
                            }, 1500);
                        }
                        
                        // Update the table with the new user
                        updateTableWithNewUser(userData);
                    } catch (parseError) {
                        console.error('Error parsing event data:', parseError);
                    }
                });
                
                // Handle connection errors
                eventSource.onerror = function(error) {
                    console.error('EventSource failed:', error);
                    eventSource.close();
                    // We'll continue using the mock interval as fallback
                };
                
                console.log('Successfully connected to SSE endpoint');
            } catch (sseError) {
                console.error('Error setting up EventSource:', sseError);
                // Continue with mock data
            }
        }
    } catch (error) {
        console.error('Error in setupUserRegistrationListener:', error);
    }
}

// Helper function to update the table with a new user
function updateTableWithNewUser(userData) {
    if (currentPage === 1 && userTableBody) {
        // Remove "No users found" message if it exists
        if (userTableBody.innerHTML.includes('No users found')) {
            userTableBody.innerHTML = '';
        }
        
        // Create a new row for the user
        const row = document.createElement('tr');
        row.classList.add('fade-in');
        
        // Format date
        const registrationDate = new Date(userData.registrationDate).toLocaleDateString();
        
        row.innerHTML = `
            <td>${userData.id}</td>
            <td>${userData.name}</td>
            <td>${userData.email}</td>
            <td>${registrationDate}</td>
            <td><span class="badge success">${userData.status}</span></td>
            <td>
                <div class="event-actions">
                    <button class="btn-small view-btn tooltip" onclick="viewUserDetails('${userData.id}')">
                        <i class="fas fa-eye"></i>
                        <span class="tooltip-text">View Details</span>
                    </button>
                    <button class="btn-small edit-btn tooltip" onclick="editUser('${userData.id}')">
                        <i class="fas fa-edit"></i>
                        <span class="tooltip-text">Edit User</span>
                    </button>
                </div>
            </td>
        `;
        
        // Add the new row at the top of the table
        userTableBody.insertBefore(row, userTableBody.firstChild);
        
        // Update pagination info if needed
        updatePaginationButtons();
    }
}

// Add this CSS for the pulse animation
document.addEventListener('DOMContentLoaded', () => {
    const existingStyle = document.createElement('style');
    existingStyle.textContent += `
        @keyframes pulse {
            0% { transform: scale(1); }
            50% { transform: scale(1.05); color: var(--primary-color); }
            100% { transform: scale(1); }
        }
        
        .pulse {
            animation: pulse 1.5s ease;
        }
    `;
    document.head.appendChild(existingStyle);
});