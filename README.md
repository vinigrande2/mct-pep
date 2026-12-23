# Portal MCT – IFSP Campus Presidente Epitácio

Portal estático (HTML + CSS + JavaScript puros) da **Mostra Científica, Cultural e Tecnológica (MCT / MC²T)**, servido por `nginx:alpine` em Docker.
Substitui a instância legada em WordPress/PHP 5 (`pep2.ifsp.edu.br/mct/`).

```
.
├── docker-compose.yml      # serviço mct-web (rede externa proxy_net, sem portas no host)
├── nginx.conf              # gzip, cache, fallback, cabeçalhos de segurança
└── public/                 # raiz do site (montada somente leitura)
    ├── index.html
    ├── assets/             # style.css, app.js, favicon.svg
    ├── data/anais.json     # índice dos anais (sem cache)
    └── anais/              # PDFs dos anais (edições 2015–2026)
```

## 1. Subir o serviço

Pré-requisito: a rede `proxy_net` (a mesma do Nginx Proxy Manager) deve existir.

```bash
docker network inspect proxy_net >/dev/null 2>&1 || docker network create proxy_net
docker compose up -d
docker compose ps                      # STATUS deve ficar "healthy"
docker exec mct-web nginx -t           # valida a configuração
docker exec mct-web wget -qO- http://127.0.0.1/data/anais.json
```

Após editar `nginx.conf`: `docker exec mct-web nginx -s reload`.
Alterações em `public/` são servidas imediatamente (volume montado, sem rebuild).

## 2. Publicar no Nginx Proxy Manager (host 10.117.50.98)

1. DNS: crie o registro `mct.pep3.ifsp.edu.br` apontando para `10.117.50.98`.
2. NPM → **Hosts → Proxy Hosts → Add Proxy Host**:
   - Domain Names: `mct.pep3.ifsp.edu.br`
   - Scheme: `http` · Forward Hostname/IP: `mct-web` · Forward Port: `80`
   - Marque *Block Common Exploits*.
3. Aba **SSL**: *Request a new SSL Certificate* (Let's Encrypt), *Force SSL*, *HTTP/2 Support* e, após validar, *HSTS*.
4. Teste: `curl -I https://mct.pep3.ifsp.edu.br/`.

> O container do NPM precisa estar conectado à `proxy_net` para resolver o nome `mct-web`.

## 3. Adicionar uma nova edição / PDF

1. Copie o PDF para `public/anais/` usando nome sem espaços nem acentos, ex.: `mct-2027.pdf`.
2. Acrescente um objeto em `public/data/anais.json` (a ordem não importa; o site ordena por ano decrescente):

   ```json
   {
     "ano": 2027,
     "edicao": "15ª edição",
     "tema": "Tema da edição",
     "resumo": "Breve descrição exibida no card e usada na busca.",
     "issn": "2675-9241",
     "arquivo": "anais/mct-2027.pdf"
   }
   ```

   `arquivo` aceita caminho relativo (`anais/...`) ou URL `https://`. Outros esquemas são ignorados por segurança.
3. Valide o JSON antes de publicar:

   ```bash
   python3 -m json.tool public/data/anais.json >/dev/null && echo "JSON OK"
   ```

4. Pronto — `anais.json` é servido com `no-cache`, então a atualização aparece no próximo acesso.

> **Importante:** PDFs, imagens, CSS e JS têm cache de 30 dias. Para substituir um PDF já publicado, use **novo nome de arquivo** (ex.: `mct-2027-v2.pdf`). Ao alterar `style.css`/`app.js`, incremente o `?v=` em `index.html`.
>
> **Nota sobre Git:** os 13 PDFs já incluídos em `public/anais/` somam ~430 MB (maior arquivo: ~70 MB). Caso versione o repositório em um servidor Git remoto, considere usar Git LFS para `public/anais/*.pdf` ou transferir os PDFs diretamente ao servidor via `rsync`/`scp`.

Para editar os textos da edição atual (sobre, datas, orientações), altere diretamente `public/index.html`.

## 4. Redirect 301 a partir de `pep2.ifsp.edu.br/mct/`

Teste primeiro com `302` e só troque para `301` após validar (o 301 fica em cache nos navegadores).

**Opção A – servidor legado Apache/WordPress** (`.htaccess` na raiz do `pep2`, *antes* do bloco `# BEGIN WordPress`):

```apache
RewriteEngine On
RewriteRule ^mct(/.*)?$ https://mct.pep3.ifsp.edu.br/ [R=301,L]
```

**Opção B – `pep2` atrás de Nginx / NPM** (Proxy Host `pep2.ifsp.edu.br` → aba *Advanced*):

```nginx
location ^~ /mct {
    return 301 https://mct.pep3.ifsp.edu.br/;
}
```

Verificação:

```bash
curl -sI https://pep2.ifsp.edu.br/mct/ | grep -iE '^(HTTP|location)'
```

Links antigos para PDFs (`/mct/wp-content/uploads/...`) também cairão na página inicial; se houver links externos relevantes, crie regras específicas mapeando cada arquivo para `https://mct.pep3.ifsp.edu.br/anais/<arquivo>.pdf`.

## 5. Checklist de deploy

- [ ] `proxy_net` existe e o NPM está conectado a ela
- [ ] `docker compose up -d` → `mct-web` em estado *healthy*; `nginx -t` OK
- [x] `anais.json` validado e os 13 PDFs reais (2015–2026 + Adendo 2025) copiados para `public/anais/`
- [ ] DNS `mct.pep3.ifsp.edu.br` → `10.117.50.98`
- [ ] Proxy Host + certificado SSL no NPM; HTTPS respondendo
- [ ] Busca, filtro por ano e links de PDF testados em desktop e celular
- [ ] Redirect de `pep2.ifsp.edu.br/mct/` testado com 302 e promovido a 301
- [ ] Instância WordPress legada desativada após período de observação
