// Entrada serverless para a Vercel: /api/* e /produto/* (metadados de cada produto) caem aqui.
import '../server/env.js';
import { createApp } from '../server/app.js';

export default createApp();
