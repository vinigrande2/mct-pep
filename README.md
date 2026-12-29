# Portal MCT – IFSP Campus Presidente Epitácio

Portal estático (HTML + CSS + JavaScript puros) da **Mostra Científica, Cultural e Tecnológica (MCT / MC²T)**, servido por `nginx:alpine` em Docker.
Substitui a instância legada em WordPress/PHP 5 (`pep2.ifsp.edu.br/mct/`).

```
.
├── docker-compose.yml              # serviço mct-web (rede externa proxy_net, sem portas no host)
├── nginx.conf                      # gzip, cache, fallback, cabeçalhos de segurança e redirects defensivos
└── public/                         # raiz do site (montada somente leitura)
    ├── index.html                  # portal principal (edições em destaque, anais e contato)
    ├── 2025/                       # acervo completo da 13ª MC²T / 22ª SNCT (CNPq 421759/2025-9)
    │   ├── index.html
    │   ├── submissao.html
    │   ├── programacao-mc2t.html
    │   └── programacao-snct.html
    ├── 2026/                       # acervo completo da 14ª MC²T / 23ª SNCT
    │   ├── index.html
    │   ├── submissao.html
    │   ├── programacao-mc2t.html
    │   └── programacao-snct.html
    ├── assets/                     # style.css, app.js, programacao.js, favicon.svg
    ├── data/                       # índices JSON (sem cache)
    │   ├── anais.json
    │   ├── snct-2025.json          # 53 atividades da 22ª SNCT
    │   ├── snct-2026.json          # 80 atividades da 23ª SNCT
    │   └── programacao-mc2t-2026.json  # 22 sessões e 123 trabalhos da 14ª MC²T
    ├── arquivos/                   # documentos das edições 2025 e 2026
    │   ├── 2025/                   # programação geral, 6 cronogramas por curso, SNCT PDF e 3 modelos
    │   └── 2026/                   # programação MC²T PDF e 2 modelos
    └── anais/                      # PDFs dos anais (edições 2015–2026 + Adendo 2025)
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

## 4. Redirect 301 a partir de `pep2.ifsp.edu.br` (`/mct/`, `/mct2025/` e `eventos`)

Teste primeiro com `302` (`R=302` / `return 302`) e só troque para `301` após validar (o 301 fica em cache nos navegadores).
As regras abaixo cobrem **todos os links citados nos relatórios do CNPq** (Processo `421759/2025-9`), os uploads de 2025/2026 e as páginas de `/mct/` e `/mct2025/`.

> **Observação:** as URLs legadas `/mct/index.php/submissao-de-trabalhos` e `/mct/index.php/programacao-mc2t` apontam para a edição 2026 (mais recente), e ambas as páginas exibem um aviso/link em destaque no topo para acessar diretamente as versões de **2025 (CNPq)**.

### Tabela de mapeamento de links (`pep2.ifsp.edu.br/mct*` → `mct.pep3.ifsp.edu.br`)

#### Links citados diretamente nos relatórios do CNPq (Processo `421759/2025-9`)

| Origem (`pep2.ifsp.edu.br`) | Destino (`mct.pep3.ifsp.edu.br`) | Observação |
| --- | --- | --- |
| `https://pep2.ifsp.edu.br/mct/` | `https://mct.pep3.ifsp.edu.br/` | Portal principal (com destaque para 2026 e 2025) |
| `https://pep2.ifsp.edu.br/mct2025/` | `https://mct.pep3.ifsp.edu.br/2025/` | Página completa da 13ª MC²T (2025) |
| `https://pep2.ifsp.edu.br/mct/index.php/submissao-de-trabalhos` | `https://mct.pep3.ifsp.edu.br/2026/submissao.html` | Contém aviso no topo com link direto para `/2025/submissao.html` |
| `https://pep2.ifsp.edu.br/mct/index.php/programacao-mc2t` | `https://mct.pep3.ifsp.edu.br/2026/programacao-mc2t.html` | Contém aviso no topo com link direto para `/2025/programacao-mc2t.html` |
| `https://pep2.ifsp.edu.br/mct/index.php/resumos-expandidos` | `https://mct.pep3.ifsp.edu.br/#anais` | Acervo completo de Anais (2015–2026 + Adendo 2025) |
| `https://pep2.ifsp.edu.br/mct/wp-content/uploads/2025/12/Anais_17_12_2025_pagenumber.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2025.pdf` | Anais da 13ª MC²T (2025) |
| `https://pep2.ifsp.edu.br/mct/wp-content/uploads/2026/11/Adendo-aos-anais-da-Mc2T-2025.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2025-adendo.pdf` | Adendo aos Anais da MC²T 2025 |
| `https://pep2.ifsp.edu.br/mct2025/wp-content/uploads/2025/10/Programa%C3%A7%C3%A3o_geral.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/programacao-geral-mc2t-2025.pdf` | Programação Geral (35 sessões da 13ª MC²T) |
| `http://eventos.pep2.ifsp.edu.br/evento/SNCT/8/programacao` *(subdomínio eventos)* | `https://mct.pep3.ifsp.edu.br/2025/programacao-snct.html` | Espelho estático da 22ª SNCT (53 atividades + Mostra Cultural + PDF) |

#### Páginas da Edição 2025 (`/mct2025/`)

| Origem (`pep2.ifsp.edu.br`) | Destino (`mct.pep3.ifsp.edu.br`) |
| --- | --- |
| `https://pep2.ifsp.edu.br/mct2025/` | `https://mct.pep3.ifsp.edu.br/2025/` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/submissao-de-trabalhos` | `https://mct.pep3.ifsp.edu.br/2025/submissao.html` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/programacao-mc2t` | `https://mct.pep3.ifsp.edu.br/2025/programacao-mc2t.html` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/programacao-snct` | `https://mct.pep3.ifsp.edu.br/2025/programacao-snct.html` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/resumos-expandidos` | `https://mct.pep3.ifsp.edu.br/#anais` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/organizacao` | `https://mct.pep3.ifsp.edu.br/2025/#organizacao` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/certificados` | `https://mct.pep3.ifsp.edu.br/2025/#certificados` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/competicoes` | `https://mct.pep3.ifsp.edu.br/2025/#competicoes` |
| `https://pep2.ifsp.edu.br/mct2025/index.php/submissao-de-atividades-snct` | `https://mct.pep3.ifsp.edu.br/2025/#submissao-snct` |
| `https://pep2.ifsp.edu.br/mct2025/*` *(catch-all restante)* | `https://mct.pep3.ifsp.edu.br/2025/` |

#### Páginas da Edição 2026 (`/mct/`)

| Origem (`pep2.ifsp.edu.br`) | Destino (`mct.pep3.ifsp.edu.br`) |
| --- | --- |
| `https://pep2.ifsp.edu.br/mct/` | `https://mct.pep3.ifsp.edu.br/` |
| `https://pep2.ifsp.edu.br/mct/index.php/submissao-de-trabalhos` | `https://mct.pep3.ifsp.edu.br/2026/submissao.html` |
| `https://pep2.ifsp.edu.br/mct/index.php/programacao-mc2t` | `https://mct.pep3.ifsp.edu.br/2026/programacao-mc2t.html` |
| `https://pep2.ifsp.edu.br/mct/index.php/programacao-snct` | `https://mct.pep3.ifsp.edu.br/2026/programacao-snct.html` |
| `https://pep2.ifsp.edu.br/mct/index.php/resumos-expandidos` | `https://mct.pep3.ifsp.edu.br/#anais` |
| `https://pep2.ifsp.edu.br/mct/index.php/organizacao` | `https://mct.pep3.ifsp.edu.br/2026/#organizacao` |
| `https://pep2.ifsp.edu.br/mct/index.php/certificados` | `https://mct.pep3.ifsp.edu.br/2026/#certificados` |
| `https://pep2.ifsp.edu.br/mct/index.php/submissao-de-atividades-snct` | `https://mct.pep3.ifsp.edu.br/2026/#submissao-snct` |
| `https://pep2.ifsp.edu.br/mct/index.php/contato` | `https://mct.pep3.ifsp.edu.br/#contato` |
| `https://pep2.ifsp.edu.br/mct/*` *(catch-all restante)* | `https://mct.pep3.ifsp.edu.br/` |

#### Arquivos e documentos de 2025 e 2026 (`wp-content/uploads/`)

Nos redirecionamentos abaixo, os arquivos de 2025 aceitam tanto `/mct/` quanto `/mct2025/` como prefixo, e tanto a forma com acento quanto percent-encoded.

| Origem (`pep2.ifsp.edu.br`) | Destino (`mct.pep3.ifsp.edu.br`) |
| --- | --- |
| `.../mct[2025]/wp-content/uploads/2026/11/Anais-da-Mostra-2026.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2026.pdf` |
| `.../mct[2025]/wp-content/uploads/2026/11/Adendo-aos-anais-da-Mc2T-2025.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2025-adendo.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/12/Anais_17_12_2025_pagenumber.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Programação_geral.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/programacao-geral-mc2t-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Administração_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-administracao-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Indústria_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-industria-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Informática_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-informatica-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Letras_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-letras-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Pedagogia_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-pedagogia-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/10/Química_cronograma_MCT.pdf` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-quimica-2025.pdf` |
| `.../mct[2025]/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC²T.docx` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.docx` |
| `.../mct[2025]/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC²T.odt` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.odt` |
| `.../mct[2025]/wp-content/uploads/2025/07/2025_Modelo-da-Apresentação-Oral-para-a-MC²T.pptx` | `https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-apresentacao-oral-mc2t-2025.pptx` |
| `.../mct/wp-content/uploads/2026/08/2026_Modelo-de-Resumo-da-MC²T_final-1.docx` | `https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-resumo-mc2t-2026.docx` |
| `.../mct/wp-content/uploads/2026/08/2026_Modelo-da-Apresentação-Oral-para-a-MC²T.pptx` | `https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-apresentacao-oral-mc2t-2026.pptx` |

#### Anais anteriores (2015–2024)

Estes PDFs já existem em `public/anais/` e também estão cobertos por regras específicas nas Opções A e B abaixo:

| Origem (`pep2.ifsp.edu.br/mct[2025]/wp-content/uploads/...`) | Destino (`mct.pep3.ifsp.edu.br`) |
| --- | --- |
| `.../2025/03/Edição-2024-–-Anais-da-Mostra-Científica-Cultural-e-Tecnológica_Versão-Final.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2024.pdf` |
| `.../2024/04/ANAIS-MCCT-2023-final.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2023.pdf` |
| `.../2023/05/ANAIS-MCCT-2022-completo.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2022.pdf` |
| `.../2021/12/Anais-MCCT-2021.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2021.pdf` |
| `.../2020/12/Anais-MCCT-2020.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2020.pdf` |
| `.../2020/06/Anais-Mostra-2019.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2019.pdf` |
| `.../2019/09/Anais-da-VI-Mostra-Científica-Cultural-e-Tecnológica-2018.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2018.pdf` |
| `.../2019/09/Anais-da-V-Mostra-Científica-Cultural-e-Tecnológica-2017.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2017.pdf` |
| `.../2019/09/Anais-da-IV-Mostra-Científica-Cultural-e-Tecnológica-2016.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2016.pdf` |
| `.../2019/09/Anais-da-III-Mostra-Científica-Cultural-e-Tecnológica-2015.pdf` | `https://mct.pep3.ifsp.edu.br/anais/mct-2015.pdf` |

> As 3 portarias e 2 notícias institucionais citadas no relatório do CNPq estão hospedadas em `pep.ifsp.edu.br` (não em `pep2.ifsp.edu.br`) e continuam linkadas diretamente na página da edição 2025.

**Opção A – servidor legado Apache/WordPress** (`.htaccess` na raiz do `pep2`, *antes* do bloco `# BEGIN WordPress`):

```apache
RewriteEngine On

# --- Anais 2025 e 2026 (uploads de /mct/ e /mct2025/) ---
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/12/Anais_17_12_2025_pagenumber\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2026/11/Adendo-aos-anais-da-Mc2T-2025\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2025-adendo.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2026/11/Anais-da-Mostra-2026\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2026.pdf [R=301,L,NC]

# --- Anais anteriores (2015-2024) ---
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/03/Edi[^/]+-2024-[^/]+-Anais-[^/]+\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2024.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2024/04/ANAIS-MCCT-2023-final\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2023.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2023/05/ANAIS-MCCT-2022-completo\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2022.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2021/12/Anais-MCCT-2021\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2021.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2020/12/Anais-MCCT-2020\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2020.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2020/06/Anais-Mostra-2019\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2019.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-VI-Mostra-[^/]+-2018\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2018.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-V-Mostra-[^/]+-2017\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2017.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-IV-Mostra-[^/]+-2016\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2016.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-III-Mostra-[^/]+-2015\.pdf$ https://mct.pep3.ifsp.edu.br/anais/mct-2015.pdf [R=301,L,NC]

# --- Programação e cronogramas de 2025 ---
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Programa[^/]+_geral\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/programacao-geral-mc2t-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Administra[^/]+_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-administracao-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Ind[^/]+stria_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-industria-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Inform[^/]+tica_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-informatica-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Letras_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-letras-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Pedagogia_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-pedagogia-2025.pdf [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/10/Qu[^/]+mica_cronograma_MCT\.pdf$ https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-quimica-2025.pdf [R=301,L,NC]

# --- Modelos de 2025 ---
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC[^/]+T\.docx$ https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.docx [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC[^/]+T\.odt$ https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.odt [R=301,L,NC]
RewriteRule ^mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-da-Apresenta[^/]+-Oral-para-a-MC[^/]+T\.pptx$ https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-apresentacao-oral-mc2t-2025.pptx [R=301,L,NC]

# --- Modelos de 2026 ---
RewriteRule ^mct/wp-content/uploads/2026/08/2026_Modelo-de-Resumo-da-MC[^/]+T_final-1\.docx$ https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-resumo-mc2t-2026.docx [R=301,L,NC]
RewriteRule ^mct/wp-content/uploads/2026/08/2026_Modelo-da-Apresenta[^/]+-Oral-para-a-MC[^/]+T\.pptx$ https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-apresentacao-oral-mc2t-2026.pptx [R=301,L,NC]

# --- Páginas da edição 2025 (/mct2025/) ---
RewriteRule ^mct2025(?:/index\.php)?/submissao-de-trabalhos/?$ https://mct.pep3.ifsp.edu.br/2025/submissao.html [R=301,L,NC]
RewriteRule ^mct2025(?:/index\.php)?/programacao-mc2t/?$ https://mct.pep3.ifsp.edu.br/2025/programacao-mc2t.html [R=301,L,NC]
RewriteRule ^mct2025(?:/index\.php)?/programacao-snct/?$ https://mct.pep3.ifsp.edu.br/2025/programacao-snct.html [R=301,L,NC]
RewriteRule ^mct2025(?:/index\.php)?/resumos-expandidos/?$ https://mct.pep3.ifsp.edu.br/#anais [R=301,L,NE,NC]
RewriteRule ^mct2025(?:/index\.php)?/organizacao/?$ https://mct.pep3.ifsp.edu.br/2025/#organizacao [R=301,L,NE,NC]
RewriteRule ^mct2025(?:/index\.php)?/certificados/?$ https://mct.pep3.ifsp.edu.br/2025/#certificados [R=301,L,NE,NC]
RewriteRule ^mct2025(?:/index\.php)?/competicoes/?$ https://mct.pep3.ifsp.edu.br/2025/#competicoes [R=301,L,NE,NC]
RewriteRule ^mct2025(?:/index\.php)?/submissao-de-atividades-snct/?$ https://mct.pep3.ifsp.edu.br/2025/#submissao-snct [R=301,L,NE,NC]

# --- Páginas da edição 2026 (/mct/) ---
RewriteRule ^mct(?:/index\.php)?/submissao-de-trabalhos/?$ https://mct.pep3.ifsp.edu.br/2026/submissao.html [R=301,L,NC]
RewriteRule ^mct(?:/index\.php)?/programacao-mc2t/?$ https://mct.pep3.ifsp.edu.br/2026/programacao-mc2t.html [R=301,L,NC]
RewriteRule ^mct(?:/index\.php)?/programacao-snct/?$ https://mct.pep3.ifsp.edu.br/2026/programacao-snct.html [R=301,L,NC]
RewriteRule ^mct(?:/index\.php)?/resumos-expandidos/?$ https://mct.pep3.ifsp.edu.br/#anais [R=301,L,NE,NC]
RewriteRule ^mct(?:/index\.php)?/organizacao/?$ https://mct.pep3.ifsp.edu.br/2026/#organizacao [R=301,L,NE,NC]
RewriteRule ^mct(?:/index\.php)?/certificados/?$ https://mct.pep3.ifsp.edu.br/2026/#certificados [R=301,L,NE,NC]
RewriteRule ^mct(?:/index\.php)?/submissao-de-atividades-snct/?$ https://mct.pep3.ifsp.edu.br/2026/#submissao-snct [R=301,L,NE,NC]
RewriteRule ^mct(?:/index\.php)?/contato/?$ https://mct.pep3.ifsp.edu.br/#contato [R=301,L,NE,NC]

# --- Catch-alls (sempre por último) ---
RewriteRule ^mct2025(?:/.*)?$ https://mct.pep3.ifsp.edu.br/2025/ [R=301,L,NC]
RewriteRule ^mct(?:/.*)?$ https://mct.pep3.ifsp.edu.br/ [R=301,L,NC]
```

**Opção B – `pep2` atrás de Nginx / NPM** (Proxy Host `pep2.ifsp.edu.br` → aba *Advanced*):

> **Atenção:** **não** utilize `location ^~ /mct` nem `location ^~ /mct2025` junto das regras abaixo. No Nginx, o modificador `^~` interrompe imediatamente a avaliação de todas as regras regex (`location ~*`), fazendo todos os links de PDFs, modelos e páginas caírem direto no catch-all. Todas as regras abaixo usam `location ~*` (100% ASCII com `[^/]+` nos trechos acentuados/sobrescritos) e os catch-alls ficam obrigatoriamente por **último**. Caso já tenha testado com `301`, use `curl -sI` ou uma janela anônima para evitar o cache antigo do navegador.

```nginx
# --- Anais 2025 e 2026 (uploads de /mct/ e /mct2025/) ---
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/12/Anais_17_12_2025_pagenumber\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2026/11/Adendo-aos-anais-da-Mc2T-2025\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2025-adendo.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2026/11/Anais-da-Mostra-2026\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2026.pdf;
}

# --- Anais anteriores (2015-2024) ---
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/03/Edi[^/]+-2024-[^/]+-Anais-[^/]+\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2024.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2024/04/ANAIS-MCCT-2023-final\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2023.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2023/05/ANAIS-MCCT-2022-completo\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2022.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2021/12/Anais-MCCT-2021\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2021.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2020/12/Anais-MCCT-2020\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2020.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2020/06/Anais-Mostra-2019\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2019.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-VI-Mostra-[^/]+-2018\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2018.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-V-Mostra-[^/]+-2017\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2017.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-IV-Mostra-[^/]+-2016\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2016.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2019/09/Anais-da-III-Mostra-[^/]+-2015\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/anais/mct-2015.pdf;
}

# --- Programação e cronogramas de 2025 ---
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Programa[^/]+_geral\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/programacao-geral-mc2t-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Administra[^/]+_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-administracao-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Ind[^/]+stria_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-industria-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Inform[^/]+tica_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-informatica-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Letras_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-letras-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Pedagogia_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-pedagogia-2025.pdf;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/10/Qu[^/]+mica_cronograma_MCT\.pdf$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/cronograma-quimica-2025.pdf;
}

# --- Modelos de 2025 e 2026 ---
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC[^/]+T\.docx$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.docx;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-de-Resumo-da-MC[^/]+T\.odt$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-resumo-mc2t-2025.odt;
}
location ~* ^/mct(?:2025)?/wp-content/uploads/2025/07/2025_Modelo-da-Apresenta[^/]+-Oral-para-a-MC[^/]+T\.pptx$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2025/modelo-apresentacao-oral-mc2t-2025.pptx;
}
location ~* ^/mct/wp-content/uploads/2026/08/2026_Modelo-de-Resumo-da-MC[^/]+T_final-1\.docx$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-resumo-mc2t-2026.docx;
}
location ~* ^/mct/wp-content/uploads/2026/08/2026_Modelo-da-Apresenta[^/]+-Oral-para-a-MC[^/]+T\.pptx$ {
    return 301 https://mct.pep3.ifsp.edu.br/arquivos/2026/modelo-apresentacao-oral-mc2t-2026.pptx;
}

# --- Páginas da edição 2025 (/mct2025/) ---
location ~* ^/mct2025(?:/index\.php)?/submissao-de-trabalhos/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/submissao.html; }
location ~* ^/mct2025(?:/index\.php)?/programacao-mc2t/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/programacao-mc2t.html; }
location ~* ^/mct2025(?:/index\.php)?/programacao-snct/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/programacao-snct.html; }
location ~* ^/mct2025(?:/index\.php)?/resumos-expandidos/?$ { return 301 https://mct.pep3.ifsp.edu.br/#anais; }
location ~* ^/mct2025(?:/index\.php)?/organizacao/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/#organizacao; }
location ~* ^/mct2025(?:/index\.php)?/certificados/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/#certificados; }
location ~* ^/mct2025(?:/index\.php)?/competicoes/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/#competicoes; }
location ~* ^/mct2025(?:/index\.php)?/submissao-de-atividades-snct/?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/#submissao-snct; }

# --- Páginas da edição 2026 (/mct/) ---
location ~* ^/mct(?:/index\.php)?/submissao-de-trabalhos/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/submissao.html; }
location ~* ^/mct(?:/index\.php)?/programacao-mc2t/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/programacao-mc2t.html; }
location ~* ^/mct(?:/index\.php)?/programacao-snct/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/programacao-snct.html; }
location ~* ^/mct(?:/index\.php)?/resumos-expandidos/?$ { return 301 https://mct.pep3.ifsp.edu.br/#anais; }
location ~* ^/mct(?:/index\.php)?/organizacao/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/#organizacao; }
location ~* ^/mct(?:/index\.php)?/certificados/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/#certificados; }
location ~* ^/mct(?:/index\.php)?/submissao-de-atividades-snct/?$ { return 301 https://mct.pep3.ifsp.edu.br/2026/#submissao-snct; }
location ~* ^/mct(?:/index\.php)?/contato/?$ { return 301 https://mct.pep3.ifsp.edu.br/#contato; }

# --- Catch-alls (sempre por último, sem ^~) ---
location ~* ^/mct2025(?:/.*)?$ { return 301 https://mct.pep3.ifsp.edu.br/2025/; }
location ~* ^/mct(?:/.*)?$ { return 301 https://mct.pep3.ifsp.edu.br/; }
```

**Opcional – subdomínio `eventos.pep2.ifsp.edu.br`:**
Caso deseje redirecionar também a programação da SNCT 2025 citada no relatório do CNPq (`http://eventos.pep2.ifsp.edu.br/evento/SNCT/8/programacao`):

```nginx
location = /evento/SNCT/8/programacao {
    return 301 https://mct.pep3.ifsp.edu.br/2025/programacao-snct.html;
}
```

Verificação:

```bash
curl -sI https://pep2.ifsp.edu.br/mct/ | grep -iE '^(HTTP|location)'
curl -sI https://pep2.ifsp.edu.br/mct2025/ | grep -iE '^(HTTP|location)'
curl -sI https://pep2.ifsp.edu.br/mct2025/wp-content/uploads/2025/10/Programa%C3%A7%C3%A3o_geral.pdf | grep -iE '^(HTTP|location)'
```

## 5. Checklist de deploy

- [ ] `proxy_net` existe e o NPM está conectado a ela
- [ ] `docker compose up -d` → `mct-web` em estado *healthy*; `nginx -t` OK
- [x] `anais.json` validado e os 13 PDFs reais (2015–2026 + Adendo 2025) copiados para `public/anais/`
- [x] Conteúdos de 2025 e 2026 incorporados em `public/2025/`, `public/2026/`, `public/arquivos/` e `public/data/`
- [ ] DNS `mct.pep3.ifsp.edu.br` → `10.117.50.98`
- [ ] Proxy Host + certificado SSL no NPM; HTTPS respondendo
- [ ] Busca, filtro por ano e links de PDF testados em desktop e celular
- [ ] Redirect de `pep2.ifsp.edu.br/mct/` testado com 302 e promovido a 301
- [ ] Instância WordPress legada desativada após período de observação
