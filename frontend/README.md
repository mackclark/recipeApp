# Recipe App – React + Material UI frontend

## Development

1. Install dependencies:
   ```bash
   cd frontend && npm install
   ```

2. Start the **backend** (from repo root) so the API is available:
   ```bash
   cd backend && source venv/bin/activate && uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```

3. Start the **frontend** dev server (in another terminal):
   ```bash
   cd frontend && npm run dev
   ```

4. Open **http://localhost:5173**. The Vite dev server proxies `/api` to the backend at port 8000.

## Production build

From the `frontend` directory:

```bash
npm run build
```

Then run the FastAPI app as usual; it will serve the built files from `frontend/dist` at `/`.
