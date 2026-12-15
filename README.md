# Matheus Berno

[theuxdev.uk](https://www.theuxdev.uk)

Para rodar localmente, execute `python -m http.server 8000 --bind 127.0.0.1 --directory public` e abra [localhost:8000](http://127.0.0.1:8000/).

Na Vercel, use a raiz do repositório. Os arquivos estáticos ficam em `public/`.

A API de contato usa `RESEND_API_KEY` em produção e envia para `info@theuxdev.uk`.

Execute `node --test` para testar sem enviar e-mail.
