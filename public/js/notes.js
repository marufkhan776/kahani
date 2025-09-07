class NotesApp {
    constructor(socket, roomCode) {
        this.socket = socket;
        this.roomCode = roomCode;
        this.editor = null;
        this.updateTimeout = null;
        this.isUpdating = false;
        this.lastLocalChange = 0;
        this.lastRemoteChange = 0;
        this.pendingChanges = [];
        
        this.init();
        this.setupSocketListeners();
    }

    init() {
        this.editor = document.getElementById('notesEditor');
        this.boldBtn = document.getElementById('boldBtn');
        this.italicBtn = document.getElementById('italicBtn');
        this.underlineBtn = document.getElementById('underlineBtn');
        this.headingSelect = document.getElementById('headingSelect');
        this.listBtn = document.getElementById('listBtn');
        this.codeBtn = document.getElementById('codeBtn');
        
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Editor content changes
        this.editor.addEventListener('input', () => {
            this.handleContentChange();
        });

        this.editor.addEventListener('paste', (e) => {
            // Handle paste events
            e.preventDefault();
            const text = e.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, text);
        });

        // Formatting buttons
        this.boldBtn.addEventListener('click', () => {
            this.toggleFormat('bold');
        });

        this.italicBtn.addEventListener('click', () => {
            this.toggleFormat('italic');
        });

        this.underlineBtn.addEventListener('click', () => {
            this.toggleFormat('underline');
        });

        this.listBtn.addEventListener('click', () => {
            this.toggleFormat('insertUnorderedList');
        });

        this.codeBtn.addEventListener('click', () => {
            this.insertCode();
        });

        this.headingSelect.addEventListener('change', (e) => {
            this.changeHeading(e.target.value);
        });
        
        document.getElementById('exportPdfBtn').addEventListener('click', () => {
            this.exportAsPDF();
        });

        // Handle selection changes to update button states
        this.editor.addEventListener('selectionchange', () => {
            this.updateButtonStates();
        });

        document.addEventListener('selectionchange', () => {
            if (this.editor.contains(document.getSelection().anchorNode)) {
                this.updateButtonStates();
            }
        });
    }

    setupSocketListeners() {
        this.socket.on('notesUpdate', (data) => {
            this.handleRemoteUpdate(data);
        });
    }

    handleContentChange() {
        // Debounce updates to avoid excessive network traffic
        clearTimeout(this.updateTimeout);
        this.updateTimeout = setTimeout(() => {
            if (!this.isUpdating) {
                const content = this.editor.innerHTML;
                
                console.log('Broadcasting notes update');
                this.socket.emit('notesUpdate', {
                    content: content,
                    roomCode: this.roomCode
                });
            }
        }, 500); // Increased debounce for better performance
    }

    handleRemoteUpdate(data) {
        const content = data.content || data;
        console.log('Received remote notes update');
        
        this.isUpdating = true;
        
        // Save cursor position
        const selection = window.getSelection();
        let range = null;
        if (selection.rangeCount > 0) {
            range = selection.getRangeAt(0);
        }
        
        // Update content
        this.editor.innerHTML = content;
        
        // Restore cursor position if possible
        if (range && this.editor.contains(range.startContainer)) {
            try {
                selection.removeAllRanges();
                selection.addRange(range);
            } catch (e) {
                this.placeCursorAtEnd();
            }
        }
        
        this.isUpdating = false;
    }
    
    applyRemoteUpdate(content, timestamp) {
        this.isUpdating = true;
        this.lastRemoteChange = timestamp;
        
        // Save current cursor position and selection
        const selection = window.getSelection();
        let cursorPosition = null;
        let selectedText = '';
        
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            selectedText = selection.toString();
            
            // Calculate cursor position relative to text content
            const preCaretRange = range.cloneRange();
            preCaretRange.selectNodeContents(this.editor);
            preCaretRange.setEnd(range.startContainer, range.startOffset);
            cursorPosition = {
                offset: preCaretRange.toString().length,
                length: selectedText.length
            };
        }
        
        // Update content
        this.editor.innerHTML = content;
        
        // Restore cursor position if possible
        if (cursorPosition !== null) {
            this.restoreCursorPosition(cursorPosition);
        }
        
        this.isUpdating = false;
        console.log('Applied remote notes update');
    }
    
    restoreCursorPosition(cursorPosition) {
        try {
            const textNodes = this.getTextNodes(this.editor);
            let currentOffset = 0;
            let startNode = null;
            let startOffset = 0;
            let endNode = null;
            let endOffset = 0;
            
            // Find start position
            for (const node of textNodes) {
                const nodeLength = node.textContent.length;
                if (currentOffset + nodeLength >= cursorPosition.offset) {
                    startNode = node;
                    startOffset = cursorPosition.offset - currentOffset;
                    break;
                }
                currentOffset += nodeLength;
            }
            
            // Find end position
            const endTargetOffset = cursorPosition.offset + cursorPosition.length;
            currentOffset = 0;
            for (const node of textNodes) {
                const nodeLength = node.textContent.length;
                if (currentOffset + nodeLength >= endTargetOffset) {
                    endNode = node;
                    endOffset = endTargetOffset - currentOffset;
                    break;
                }
                currentOffset += nodeLength;
            }
            
            if (startNode) {
                const range = document.createRange();
                range.setStart(startNode, Math.min(startOffset, startNode.textContent.length));
                
                if (endNode && cursorPosition.length > 0) {
                    range.setEnd(endNode, Math.min(endOffset, endNode.textContent.length));
                } else {
                    range.collapse(true);
                }
                
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            }
        } catch (e) {
            console.warn('Failed to restore cursor position:', e);
            this.placeCursorAtEnd();
        }
    }
    
    getTextNodes(element) {
        const textNodes = [];
        const walker = document.createTreeWalker(
            element,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );
        
        let node;
        while (node = walker.nextNode()) {
            if (node.textContent.trim() !== '') {
                textNodes.push(node);
            }
        }
        
        return textNodes;
    }

    toggleFormat(command) {
        document.execCommand(command, false, null);
        this.updateButtonStates();
        this.handleContentChange();
    }

    changeHeading(tag) {
        if (tag === 'p') {
            document.execCommand('formatBlock', false, 'p');
        } else {
            document.execCommand('formatBlock', false, tag);
        }
        this.updateButtonStates();
        this.handleContentChange();
    }

    insertCode() {
        const selection = window.getSelection();
        if (selection.toString()) {
            // Wrap selected text in code tags
            document.execCommand('insertHTML', false, `<code>${selection.toString()}</code>`);
        } else {
            // Insert empty code block
            document.execCommand('insertHTML', false, '<code>code here</code>');
        }
        this.handleContentChange();
    }

    updateButtonStates() {
        // Update button active states based on current selection
        try {
            this.boldBtn.classList.toggle('active', document.queryCommandState('bold'));
            this.italicBtn.classList.toggle('active', document.queryCommandState('italic'));
            this.underlineBtn.classList.toggle('active', document.queryCommandState('underline'));
            this.listBtn.classList.toggle('active', document.queryCommandState('insertUnorderedList'));

            // Update heading select
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
                let node = selection.anchorNode;
                while (node && node !== this.editor) {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        const tagName = node.tagName.toLowerCase();
                        if (['h1', 'h2', 'h3', 'p'].includes(tagName)) {
                            this.headingSelect.value = tagName;
                            break;
                        }
                    }
                    node = node.parentNode;
                }
            }
        } catch (e) {
            // queryCommandState might fail in some browsers
            console.warn('Failed to update button states:', e);
        }
    }

    placeCursorAtEnd() {
        const range = document.createRange();
        const selection = window.getSelection();
        
        range.selectNodeContents(this.editor);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
    }

    setContent(content, timestamp = null) {
        console.log('Setting initial notes content');
        this.isUpdating = true;
        this.editor.innerHTML = content;
        this.lastRemoteChange = timestamp || Date.now();
        this.isUpdating = false;
    }

    getContent() {
        return this.editor.innerHTML;
    }

    clear() {
        this.editor.innerHTML = '<p>Start taking collaborative notes here...</p>';
        this.handleContentChange();
    }

    exportAsText() {
        const content = this.editor.innerText;
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `notes-${this.roomCode}-${Date.now()}.txt`;
        link.click();
        URL.revokeObjectURL(url);
    }

    exportAsHTML() {
        const content = this.editor.innerHTML;
        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>Notes from Room ${this.roomCode}</title>
    <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
        code { background: #f4f4f4; padding: 2px 4px; border-radius: 3px; }
    </style>
</head>
<body>
    ${content}
</body>
</html>
        `;
        
        const blob = new Blob([htmlContent], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `notes-${this.roomCode}-${Date.now()}.html`;
        link.click();
        URL.revokeObjectURL(url);
    }
    
    exportAsPDF() {
        // Create a new window with the content for printing/PDF generation
        const content = this.editor.innerHTML;
        const printWindow = window.open('', '_blank');
        
        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>Notes from Room ${this.roomCode}</title>
    <style>
        body { 
            font-family: Arial, sans-serif; 
            max-width: 800px; 
            margin: 0 auto; 
            padding: 20px; 
            line-height: 1.6;
            color: #333;
        }
        h1, h2, h3 { 
            color: #2c3e50; 
            margin-top: 1.5em; 
            margin-bottom: 0.5em; 
        }
        code { 
            background: #f4f4f4; 
            padding: 2px 4px; 
            border-radius: 3px; 
            font-family: 'Courier New', monospace;
        }
        ul, ol { 
            margin: 1em 0; 
            padding-left: 2em; 
        }
        p { 
            margin: 1em 0; 
        }
        @media print {
            body { 
                margin: 0; 
                padding: 0.5in; 
            }
        }
    </style>
</head>
<body>
    <h1>Study Notes - Room ${this.roomCode}</h1>
    <p style="color: #666; font-size: 0.9em; margin-bottom: 2em;">Generated on ${new Date().toLocaleDateString()}</p>
    ${content}
    
    <script>
        window.onload = function() {
            setTimeout(function() {
                window.print();
                setTimeout(function() {
                    window.close();
                }, 1000);
            }, 500);
        };
    </script>
</body>
</html>
        `;
        
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        
        this.showNotification('PDF download started - use your browser\'s print dialog to save as PDF', 'info');
    }
}
