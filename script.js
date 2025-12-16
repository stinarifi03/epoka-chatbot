class InstitutionChatbot {
    constructor() {
        this.model = null;
        this.knowledgeBase = [];
        this.documentEmbeddings = [];
        this.isReady = false;
    }

    async initialize() {
        try {
            console.log('Loading Universal Sentence Encoder...');
            this.model = await use.load();

            console.log('Loading knowledge base...');
            await this.loadKnowledgeBase();

            console.log('Computing embeddings...');
            await this.computeEmbeddings();

            this.isReady = true;
            this.showChatInterface();
            this.addBotMessage(
                "Hello! I'm your institution assistant. How can I help you today?"
            );

        } catch (error) {
            console.error('Initialization error:', error);
            this.showError('Failed to load the chatbot. Please refresh the page.');
        }
    }

    async loadKnowledgeBase() {
        const response = await fetch('knowledge-base.json');
        const data = await response.json();

        if (!data.documents || data.documents.length === 0) {
            throw new Error('Knowledge base is empty or invalid');
        }

        this.knowledgeBase = data.documents;
    }

    async computeEmbeddings() {
        const texts = this.knowledgeBase.map(
            doc => `${doc.title} ${doc.content}`
        );

        const embeddings = await this.model.embed(texts);
        this.documentEmbeddings = await embeddings.array();
        embeddings.dispose();
    }

    showChatInterface() {
        document.getElementById('loading').style.display = 'none';
        document.getElementById('chat-interface').style.display = 'flex';
        document.getElementById('userInput').focus();
    }

    showError(message) {
        const loadingDiv = document.getElementById('loading');
        loadingDiv.innerHTML = `<p style="color:red;text-align:center;">${message}</p>`;
    }

    async processQuery(query) {
        const startTime = Date.now();

        try {
            const queryEmbedding = await this.model.embed([query]);
            const queryVector = (await queryEmbedding.array())[0];
            queryEmbedding.dispose();

            const similarities = this.documentEmbeddings.map((docEmbedding, index) => ({
                index,
                similarity: this.cosineSimilarity(queryVector, docEmbedding),
                document: this.knowledgeBase[index]
            }));

            similarities.sort((a, b) => b.similarity - a.similarity);
            const topResults = similarities.slice(0, 3);

            const response = this.generateResponse(query, topResults);
            document.getElementById('responseTime').textContent =
                Date.now() - startTime;

            return response;

        } catch (error) {
            console.error('Query processing error:', error);
            return {
                text: "I'm sorry, I encountered an error while processing your question.",
                citations: []
            };
        }
    }

    cosineSimilarity(vecA, vecB) {
        const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
        const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
        const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
        return dotProduct / (magnitudeA * magnitudeB);
    }

    generateResponse(query, topResults) {
        if (topResults.length === 0 || topResults[0].similarity < 0.3) {
            return {
                text:
                    "I'm sorry, I don't have specific information about that topic. " +
                    "Please try rephrasing or ask about admissions, tuition, programs, housing, or contacts.",
                citations: []
            };
        }

        const bestMatch = topResults[0];
        let responseText = "";
        const citations = [];

        if (bestMatch.similarity > 0.7) {
            responseText = bestMatch.document.content;
        } else if (bestMatch.similarity > 0.5) {
            responseText = `Based on the information I have, ${bestMatch.document.content}`;
        } else {
            responseText = `I found some relevant information: ${bestMatch.document.content}`;
        }

        responseText = responseText.slice(0, 700);

        topResults.forEach(result => {
            if (result.similarity > 0.4) {
                citations.push({
                    title: result.document.title,
                    source: result.document.source,
                    url: result.document.url
                });
            }
        });

        return { text: responseText, citations };
    }

    addUserMessage(message) {
        const messagesDiv = document.getElementById('messages');
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message user-message';
        messageDiv.textContent = message;
        messagesDiv.appendChild(messageDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    addBotMessage(message, citations = []) {
        const messagesDiv = document.getElementById('messages');
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message bot-message';

        const textDiv = document.createElement('div');
        textDiv.textContent = message;
        messageDiv.appendChild(textDiv);

        if (citations.length > 0) {
            const citationDiv = document.createElement('div');
            citationDiv.className = 'citation';
            citationDiv.innerHTML =
                '<strong>Sources:</strong><br>' +
                citations
                    .map(
                        c =>
                            `📄 <a href="${c.url}" target="_blank">${c.title}</a> (${c.source})`
                    )
                    .join('<br>');
            messageDiv.appendChild(citationDiv);
        }

        messagesDiv.appendChild(messageDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    addTypingIndicator() {
        const messagesDiv = document.getElementById('messages');
        const typingDiv = document.createElement('div');
        typingDiv.className = 'message bot-message';
        typingDiv.id = 'typing-indicator';
        typingDiv.innerHTML =
            '<div style="display:flex;align-items:center;">🤖 Thinking...</div>';
        messagesDiv.appendChild(typingDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    removeTypingIndicator() {
        const typingIndicator = document.getElementById('typing-indicator');
        if (typingIndicator) typingIndicator.remove();
    }
}

// Global instance
let chatbot = new InstitutionChatbot();

// Init on load
window.addEventListener('load', () => {
    chatbot.initialize();
});

async function sendMessage() {
    const input = document.getElementById('userInput');
    const sendBtn = document.getElementById('sendBtn');
    const message = input.value.trim();

    if (!message || !chatbot.isReady) return;

    chatbot.addUserMessage(message);
    input.value = '';
    sendBtn.disabled = true;
    sendBtn.textContent = 'Thinking...';

    chatbot.addTypingIndicator();

    try {
        const response = await chatbot.processQuery(message);
        chatbot.removeTypingIndicator();
        chatbot.addBotMessage(response.text, response.citations);
    } catch (error) {
        chatbot.removeTypingIndicator();
        chatbot.addBotMessage('Sorry, something went wrong.');
    } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        input.focus();
    }
}

function handleKeyPress(event) {
    if (event.key === 'Enter') {
        sendMessage();
    }
}
