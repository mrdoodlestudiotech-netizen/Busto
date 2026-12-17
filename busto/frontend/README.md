# BUSTO Frontend (React + Vite)

Kerala live bus tracking prototype. This folder contains the React frontend only.

## Run (development)
```
npm install
npm run dev
```
Run these commands from the `frontend` folder. Open http://localhost:5173 for the User module or http://localhost:5173/admin.html for the Admin module.

## Build
```
npm run build
```

The application code is grouped under `user` and `admin`. Shared Vite configuration, dependencies, and public assets stay in this folder.

The frontend expects backend API requests under `/api`. In development, Vite proxies them to `http://localhost:3001`.
