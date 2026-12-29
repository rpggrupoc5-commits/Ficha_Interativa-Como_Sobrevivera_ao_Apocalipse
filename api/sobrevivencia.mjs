import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { atender } from '../lib/acoes-sobrevivencia.mjs';

const projectId = 'painel-ficha-apocalipse';
let app;

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'POST') return res.status(405).end();
    const token = /^Bearer ([^\s]{1,8192})$/.exec(req.headers.authorization || '')?.[1];
    if (!token) return res.status(401).end();
    try {
        if (!app) {
            const key = JSON.parse(process.env.SOBREVIVENCIA_FIREBASE_ADMIN || '{}');
            if (key.project_id !== projectId) throw Error('Projeto inválido');
            app = initializeApp({ projectId, credential: cert(key) }, 'sobrevivencia');
        }
        const user = await getAuth(app).verifyIdToken(token, true).catch(() => null);
        if (!user) return res.status(401).json({ erro: 'Sessão inválida. Entre novamente.' });
        const result = await atender(getFirestore(app), user, req.body);
        return res.status(result.erro ? 409 : 200).json(result);
    } catch {
        return res.status(503).json({ erro: 'Serviço indisponível. Tente novamente.' });
    }
}
