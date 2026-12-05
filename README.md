# Luna vs Bolt

Jogo para TikTok LIVE: dois robôs, Luna (rosa, esquerda) e Bolt (azul, direita), disputam uma barreira de energia numa siderúrgica.

- O chat escolhe o time comentando **L** / **luna** ou **B** / **bolt**: o robô estica o braço e dispara um raio repulsor da palma.
- Presentes normais: salva de mini mísseis contra a barreira.
- Presentes super: chuva de mísseis sobre a barreira.
- Cada ataque empurra a barreira para o lado do time que está perdendo; quem levar a barreira até o adversário vence a rodada.

Conexão via Euler Stream (tela de entrada) ou TikFinity (`ws://localhost:21213`). Abra ⚙ (ou tecla **S**) para configurações, presentes e modo teste. Atalhos de teste: **1**, **2**, **3**, **4**, **L**, **B**.

Arquivos: `index.html` (jogo), `chars.js` (robôs e efeitos em Canvas 2D), `controls.js` (painéis de fliperama, mãozinhas e cabos abaixo da arena), `bg.jpg` (cenário), `luna_*.webp` / `bolt_*.webp` (poses dos robôs), `sw.js` + `manifest.json` (PWA).
