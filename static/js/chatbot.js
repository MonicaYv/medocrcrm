document.addEventListener('DOMContentLoaded', function() {
    // --- DOM Elements ---
    const chatPopup = document.getElementById('chat-popup');
    const initialBotMessageElem = document.getElementById('initial-bot-message');
    const messageContainer = document.getElementById('message-container');
    const initialOptionsArea = document.getElementById('initial-options-area');
    const subOptionsArea = document.getElementById('sub-options-area');
    const startChatButton = document.getElementById('startChatButton');
    const customQueryInputArea = document.getElementById('custom-query-input-area');
    const customQueryTextarea = document.getElementById('custom-query-textarea');
    const ticketChatArea = document.getElementById('ticket-chat-area');
    const ticketChatMessages = document.getElementById('ticket-chat-messages');
    const ticketChatInput = document.getElementById('ticket-chat-input');
    const sendTicketMessageBtn = document.getElementById('send-ticket-message-btn');
    const backToTicketsBtn = document.getElementById('back-to-tickets-btn');


    // --- Global State ---
    let currentBotContent = {}; 
    let currentOptions = []; 
    let isSubOptionsDisplayed = false; 
    let currentOpenTicket = null;
 

    // --- Main Functions ---
    // Toggles the visibility of the chatbot popup
    window.toggleChat = function() {
        if (chatPopup.classList.contains('hidden')) {
            chatPopup.classList.remove('hidden');
            // Always reset visibility state when opening
            initialOptionsArea.classList.remove('hidden');
            subOptionsArea.classList.add('hidden');
            ticketChatArea.classList.add('hidden');
            currentOpenTicket = null;
            isSubOptionsDisplayed = false;
            fetchBotContent();
        } else {
            chatPopup.classList.add('hidden'); // clear content when closing 
            messageContainer.innerHTML = '';
            initialBotMessageElem.textContent = '';
            clearOptions(initialOptionsArea);
            clearOptions(subOptionsArea);
            customQueryInputArea.classList.add('hidden');
            subOptionsArea.classList.add('hidden');
            initialOptionsArea.classList.remove('hidden');
            ticketChatArea.classList.add('hidden');
            currentOpenTicket = null;
            isSubOptionsDisplayed = false;
        }
    };

    // Fetches chatbot content from the Django API
    async function fetchBotContent() {
        try {
            messageContainer.innerHTML = '<div class="bot-message text-gray-500">Loading chat content...</div>';
            clearOptions(initialOptionsArea);
            clearOptions(subOptionsArea);
            subOptionsArea.classList.add('hidden');
            isSubOptionsDisplayed = false;

            const response = await fetch('/support/get-bot-content/', {
                method: 'GET', headers: {'Content-Type': 'application/json'},
            });

            // Remove loading message before displaying new content
            messageContainer.innerHTML = '';

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.initial_message || `HTTP error! Status: ${response.status}`);
            }

            currentBotContent = await response.json();
            console.log('Fetched Bot Content:', currentBotContent);

            initialBotMessageElem.textContent = currentBotContent.initial_message || "How can I assist you?";
            currentOptions = currentBotContent.options || [];

            displayMessage(currentBotContent.initial_message, 'bot');
            displayOptions(currentOptions, initialOptionsArea);

        } catch (error) {
            // Remove loading message before showing error
            messageContainer.innerHTML = '';
            console.error('Error fetching bot content:', error);
            initialBotMessageElem.textContent = "Error loading chat.";
            displayMessage("Sorry, I'm having trouble loading content right now. Please try again later.", 'bot');
            displayOptions([{ label: "Reload", icon: "🔄", action: "reload" }], initialOptionsArea);
        }
    }

    // Displays a message in the chat history
    function displayMessage(message, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('p-2', 'rounded-lg', 'max-w-[75%]', 'my-2');

        if (sender === 'user') {
            messageDiv.classList.add('bg-living-coral', 'text-white', 'ml-auto'); // User messages align right
        } else {
            messageDiv.classList.add('bg-gray-200', 'text-gray-800'); // Bot messages align left
        }

        messageDiv.textContent = message;
        messageContainer.appendChild(messageDiv);
        messageContainer.scrollTop = messageContainer.scrollHeight; // Scroll to bottom
    }

    // Displays clickable options as buttons
    function displayOptions(options, container) {
        clearOptions(container); // Clear existing options first

        if (!options || options.length === 0) {
            if (isSubOptionsDisplayed) { 
                displayOptions([{ label: "Go Back", icon: "⬅️", action: "back_to_initial" }], container);
            } else {
                displayMessage("It seems there are no options available. Please contact support if you need help.", 'bot');
                displayOptions([{ label: "Contact Support", icon: "📞", action: "log_ticket_redirect", question: "Please describe your issue." }], container);
            }
            return;
        }

        options.forEach(option => {
            const button = document.createElement('button');
            button.classList.add(
                'bg-living-coral', 'text-white', 'px-3', 'py-2', 'rounded-md',
                'hover:bg-transparent-living-coral-500', 'transition', 'duration-200', 'ease-in-out',
                'flex', 'items-center', 'gap-2', 'text-sm', 'text-left', 'flex-grow', 'sm:flex-grow-0','cursor-pointer'
            );
            
            // Add icon if present
            if (option.icon) {
                const iconSpan = document.createElement('span');
                iconSpan.classList.add('material-symbols-outlined');
                iconSpan.textContent = option.icon;
                button.appendChild(iconSpan);
            }
            
            button.innerHTML += option.label; 

            button.onclick = () => handleOptionClick(option);
            container.appendChild(button);
        });
        messageContainer.scrollTop = messageContainer.scrollHeight; 
    }

    // Clears all options from a specific container
    function clearOptions(container) {
        while (container.firstChild) {
            container.removeChild(container.firstChild);
        }
    }

    // Handles the click event on an option button
    function handleOptionClick(option) {
        displayMessage(option.label, 'user'); 

        clearOptions(initialOptionsArea); 
        clearOptions(subOptionsArea);    

        subOptionsArea.classList.add('hidden');
        customQueryInputArea.classList.add('hidden');
        isSubOptionsDisplayed = false;

        switch (option.action) {
            case 'display_answer':
                displayMessage(option.answer, 'bot');
                displayOptions([
                    { label: "Go Back", icon: "⬅️", action: "reset_bot" }
                ], initialOptionsArea);
                initialOptionsArea.classList.remove('hidden');
                break;
            case 'reset_bot':
                messageContainer.innerHTML = '';
                initialBotMessageElem.textContent = '';
                clearOptions(initialOptionsArea);
                clearOptions(subOptionsArea);
                subOptionsArea.classList.add('hidden');
                initialOptionsArea.classList.remove('hidden');
                isSubOptionsDisplayed = false;
                fetchBotContent();
                break;

            case 'display_sub_options':
                displayMessage(option.question, 'bot'); 
                displayOptions(option.sub_options, subOptionsArea);
                initialOptionsArea.classList.add('hidden'); 
                subOptionsArea.classList.remove('hidden'); 
                isSubOptionsDisplayed = true;
                break;

            case 'redirect':
                displayMessage(`Redirecting you to: ${option.url}`, 'bot');
                setTimeout(() => window.location.href = option.url, 1000); // Redirect after a short delay
                break;

            case 'log_ticket_redirect':
                displayMessage(option.question || "Please describe your issue.", 'bot');
                setTimeout(() => {
                    toastr.success("Redirecting to support ticket page.");
                    window.location.href = option.url || "/support";
                }, 1000);
                break;

            case 'back_to_initial':
                displayMessage("Okay, returning to main options.", 'bot');
                clearOptions(subOptionsArea);
                subOptionsArea.classList.add('hidden');
                initialOptionsArea.classList.remove('hidden');
                isSubOptionsDisplayed = false;
                displayOptions(currentOptions, initialOptionsArea); 
                break;

            case 'reload':
                displayMessage("Reloading chat content...", 'bot');
                fetchBotContent();
                break;

            case 'display_user_tickets':
                displayMessage(option.question || "Please wait while we fetch your tickets.", 'bot');
                clearOptions(initialOptionsArea);
                clearOptions(subOptionsArea);
                customQueryInputArea.classList.add('hidden');
                initialOptionsArea.classList.add('hidden');
                subOptionsArea.classList.add('hidden');

                fetchUserTickets(option.api_endpoint);
                break;

            case 'open_ticket_chat':
                currentOpenTicket = option.ticket_details;

                clearOptions(initialOptionsArea);
                clearOptions(subOptionsArea);
                customQueryInputArea.classList.add('hidden');
                initialOptionsArea.classList.add('hidden');
                subOptionsArea.classList.add('hidden');
                ticketChatMessages.replaceChildren();

                displayMessage(`**Ticket #${currentOpenTicket.ticket_id}** (Status: ${currentOpenTicket.status})`, 'bot');
                displayMessage(`*Description:* ${currentOpenTicket.description}`, 'bot');

                ticketChatArea.classList.remove('hidden');
                ticketChatInput.value = ''; 
                ticketChatInput.focus();
                loadTicketMessages();
                break;

            default:
                displayMessage("I'm sorry, I don't understand that option.", 'bot');
                if (isSubOptionsDisplayed) {
                    displayOptions(currentOptions.find(o => o.sub_options && o.label === option.parentLabel)?.sub_options || [], subOptionsArea);
                } else {
                    displayOptions(currentOptions, initialOptionsArea);
                }
                break;
        }
        messageContainer.scrollTop = messageContainer.scrollHeight; // Ensure scroll to bottom after action
    }


     async function fetchUserTickets(apiEndpoint) {
        try {
            messageContainer.innerHTML = '<div class="bot-message text-gray-500">Loading your tickets...</div>';
            
            const response = await fetch(apiEndpoint, {
                method: 'GET',
                headers: {'Content-Type': 'application/json'},
            });

            messageContainer.innerHTML = '';
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || `HTTP error! Status: ${response.status}`);
            }

            const data = await response.json();
            const tickets = data.tickets || [];

            if (tickets.length === 0) {
                displayMessage("You haven't raised any tickets yet.", 'bot');
                displayOptions([
                    { label: "Go Back", icon: "⬅️", action: "reset_bot" }
                ], initialOptionsArea);
                initialOptionsArea.classList.remove('hidden'); 
                return;
            }

            displayMessage("Here are your recent tickets:", 'bot');
            
            const ticketOptions = tickets.map(ticket => ({
                label: `Ticket #${ticket.ticket_id}: ${ticket.description.substring(0, 50)}${ticket.description.length > 50 ? '...' : ''} - Status: ${ticket.status}`,
                icon: '🎫', 
                action: 'open_ticket_chat', 
                ticket_details: ticket 
            }));

            displayOptions(ticketOptions, initialOptionsArea);
            initialOptionsArea.classList.remove('hidden'); 

        } catch (error) {
            messageContainer.innerHTML = ''; 
            console.error('Error fetching user tickets:', error);
            displayMessage("Sorry, I couldn't retrieve your tickets right now. Please try again later.", 'bot');
            displayOptions([
                { label: "Reload", icon: "🔄", action: "display_user_tickets", api_endpoint: apiEndpoint },
                { label: "Go Back", icon: "⬅️", action: "reset_bot" }
            ], initialOptionsArea);
            initialOptionsArea.classList.remove('hidden');
        }
        messageContainer.scrollTop = messageContainer.scrollHeight; 
    }

    function renderTicketMessages(messages) {
        ticketChatMessages.replaceChildren();
        if (!messages.length) {
            const emptyMessage = document.createElement('p');
            emptyMessage.className = 'text-sm text-gray-500 text-center py-4';
            emptyMessage.textContent = 'No messages yet. Send a message to support.';
            ticketChatMessages.appendChild(emptyMessage);
            return;
        }

        messages.forEach(item => {
            const message = document.createElement('div');
            const isOwnMessage = item.sender_type === 'user';
            message.className = `max-w-[85%] rounded-lg p-2 mb-2 ${
                isOwnMessage ? 'ml-auto bg-blue-100' : 'mr-auto bg-white'
            }`;

            const text = document.createElement('p');
            text.className = 'text-sm text-gray-800 whitespace-pre-wrap';
            text.textContent = item.message || '';
            message.appendChild(text);

            if (item.attachment_url) {
                const attachment = document.createElement('a');
                attachment.className = 'block mt-1 text-sm text-blue-700 underline';
                attachment.href = item.attachment_url;
                attachment.target = '_blank';
                attachment.rel = 'noopener noreferrer';
                attachment.textContent = item.message_type === 'media'
                    ? 'View media'
                    : 'Download attachment';
                message.appendChild(attachment);
            }

            if (item.created_at) {
                const timestamp = document.createElement('time');
                timestamp.className = 'block mt-1 text-right text-xs text-gray-500';
                timestamp.textContent = item.created_at;
                message.appendChild(timestamp);
            }

            ticketChatMessages.appendChild(message);
        });
        ticketChatMessages.scrollTop = ticketChatMessages.scrollHeight;
    }

    async function loadTicketMessages() {
        if (!currentOpenTicket?.messages_url) {
            renderTicketMessages([]);
            return;
        }

        const loadingMessage = document.createElement('p');
        loadingMessage.className = 'text-sm text-gray-500 text-center py-4';
        loadingMessage.textContent = 'Loading messages...';
        ticketChatMessages.replaceChildren(loadingMessage);

        try {
            const response = await fetch(currentOpenTicket.messages_url, {
                headers: { 'Accept': 'application/json' },
                credentials: 'same-origin',
            });
            const data = await response.json();
            if (!response.ok || !data.success || !Array.isArray(data.messages)) {
                throw new Error(data.message || 'Unable to load ticket messages.');
            }
            window.updateUnreadMessageCount?.(data.unread_message_count);
            renderTicketMessages(data.messages);
        } catch (error) {
            console.error('Unable to load ticket messages:', error);
            ticketChatMessages.replaceChildren();
            const errorMessage = document.createElement('p');
            errorMessage.className = 'text-sm text-red-600 text-center py-4';
            errorMessage.textContent = error.message || 'Unable to load ticket messages.';
            ticketChatMessages.appendChild(errorMessage);
        }
    }

    async function sendTicketMessage() {
        const message = ticketChatInput.value.trim();
        if (!message || !currentOpenTicket?.messages_url || sendTicketMessageBtn.disabled) return;

        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;
        if (!csrfToken) {
            ticketChatMessages.textContent = 'Unable to send message: security token is missing. Refresh the page and try again.';
            return;
        }

        sendTicketMessageBtn.disabled = true;
        try {
            const response = await fetch(currentOpenTicket.messages_url, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                    'X-CSRFToken': csrfToken,
                },
                credentials: 'same-origin',
                body: new URLSearchParams({ message }),
            });
            const data = await response.json();
            if (!response.ok || !data.success || !Array.isArray(data.messages)) {
                throw new Error(data.message || 'Unable to send your message.');
            }
            ticketChatInput.value = '';
            renderTicketMessages(data.messages);
        } catch (error) {
            console.error('Unable to send ticket message:', error);
            const errorMessage = document.createElement('p');
            errorMessage.className = 'text-sm text-red-600 text-center py-2';
            errorMessage.textContent = error.message || 'Unable to send your message.';
            ticketChatMessages.appendChild(errorMessage);
        } finally {
            sendTicketMessageBtn.disabled = false;
        }
    }
    
    // Handle custom query submit
    document.getElementById('submit-custom-query-btn')?.addEventListener('click', function () {
        const query = customQueryTextarea.value.trim();
        if (!query) return;
        displayMessage(query, 'user');
        customQueryTextarea.value = '';
        
        // Fake response for now (replace with API call if needed)
        setTimeout(() => {
            displayMessage("Thanks for your query! Our support team will respond shortly.", 'bot');
            displayOptions([{ label: "Go Back", icon: "⬅️", action: "reset_bot" }], initialOptionsArea);
            customQueryInputArea.classList.add('hidden');
        }, 500);
    });
    
    sendTicketMessageBtn?.addEventListener('click', sendTicketMessage);

    ticketChatInput?.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            sendTicketMessage();
        }
    });
    
    // Back to tickets button
    backToTicketsBtn?.addEventListener('click', function () {
        ticketChatArea.classList.add('hidden');
        currentOpenTicket = null;
        fetchUserTickets('/support/get-user-tickets/');
    });
    
    // Adjust displayOptions to allow emojis
    function displayOptions(options, container) {
        clearOptions(container);
        
        options.forEach(option => {
            const button = document.createElement('button');
            button.classList.add(
                'bg-living-coral', 'text-white', 'px-3', 'py-2', 'rounded-md',
                'hover:bg-transparent-living-coral-500', 'transition', 'duration-200',
                'flex', 'items-center', 'gap-2', 'text-sm'
            );
            
            if (option.icon) {
                const iconSpan = document.createElement('span');
                if (/[\u{1F300}-\u{1FAFF}]/u.test(option.icon)) {
                    // It's an emoji
                    iconSpan.textContent = option.icon;
                } else {
                    // Material symbol
                    iconSpan.classList.add('material-symbols-outlined');
                    iconSpan.textContent = option.icon;
                }
                button.appendChild(iconSpan);
            }
            
            const labelSpan = document.createElement('span');
            labelSpan.textContent = option.label;
            button.appendChild(labelSpan);
            
            button.onclick = () => handleOptionClick(option);
            container.appendChild(button);
        });
    }
});