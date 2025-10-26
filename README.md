# PDF RAG Chatbot API

A production-ready NestJS REST API that implements Retrieval-Augmented Generation (RAG) for PDF documents.


## Tech Stack

- **Framework:** NestJS
- **Database:** MySQL + TypeORM
- **Embeddings:** Hugging Face (BAAI/bge-small-en-v1.5)
- **LLM:** Groq (Llama 3.1)
- **PDF Processing:** pdf.js-extract

## API Endpoints

### Documents
- `POST /document/upload` - Upload and process PDF
- `GET /document/list` - List all documents
- `DELETE /document/:id` - Delete document

### Q&A
- `POST /qa/ask` - Ask a question
- `GET /qa/history` - Get Q&A history
- `GET /qa/statistics` - Get usage statistics

## Setup

### Prerequisites
- Node.js 18+
- MySQL 8.0+
- Hugging Face API Key
- Groq API Key

### Installation

1. Clone the repository:
```bash
git clone https://github.com/HIMU-0010/NestJS-RAG-ChatBot.git
cd NestJS-RAG-ChatBot
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your credentials
```

4. Run the application:
```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

## Environment Variables
```env
PORT=3000
NODE_ENV=production

DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=your_password
DB_DATABASE=pdf_rag_chatbot

HUGGINGFACE_API_KEY=your_hf_key
GROQ_API_KEY=your_groq_key
EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
GROQ_MODEL=llama-3.1-8b-instant

CHUNK_SIZE=500
CHUNK_OVERLAP=50
TOP_K_CHUNKS=3
```

## Usage Examples

### Upload a PDF
```bash
curl -X POST http://localhost:3000/document/upload \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/document.pdf", "documentName": "My Document"}'
```

### Ask a Question
```bash
curl -X POST http://localhost:3000/qa/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "What is this document about?"}'
```