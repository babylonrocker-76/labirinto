# Labirinto Maledetto v10 (cooperativo)
Solo Node.js, nessuna dipendenza.

## Avvio con Docker (in background)

    docker build -t labirinto .
    docker run -d --name labirinto -p 3005:3000 -e GAME_PASSWORD=la-tua-password --restart unless-stopped labirinto

Poi apri http://localhost:3005

    docker logs -f labirinto     # vedere i messaggi (Ctrl+C esce dai log, il gioco resta attivo)
    docker stop labirinto        # fermare
    docker start labirinto       # riavviare
    docker rm -f labirinto       # rimuovere (prima di rilanciare con lo stesso nome)

## Avvio con docker compose

    cp .env.example .env          # imposta GAME_PASSWORD
    docker compose up -d --build

- Senza GAME_PASSWORD il gioco è aperto a chiunque raggiunga la porta: va bene solo in rete locale.
- Online: proxy inverso con HTTPS (es. Caddy) davanti al container e TRUST_PROXY=1.
  Il proxy non deve trattenere i dati in coda (il gioco usa Server-Sent Events).
