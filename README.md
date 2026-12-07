# Casa térrea 3D · lote 5,00 × 40,00 m

Visualização interativa em 3D de uma casa térrea construída com **Three.js** a partir da planta baixa (paredes, portas animadas, janelas, mobiliário, iluminação natural e texturas procedurais).

## Funcionalidades

- **Primeira pessoa**: caminhe pelos cômodos com colisão, abertura/fechamento de portas e HUD indicando o ambiente atual e suas dimensões.
- **Vista de cima (planta)**: alterna para câmera ortográfica sem teto, com rótulos dos cômodos, zoom, pan e duplo clique para teleportar.
- **Painel da mureta**: compare acabamentos em **Mármore** (Carrara, Calacatta, Travertino, Nero Marquina) e **Madeira** (Freijó, Carvalho claro, Nogueira, Imbuia) em tempo real.

## Controles

| Tecla / Ação | Função |
| --- | --- |
| `W` `A` `S` `D` / Setas | Andar (ou mover a planta na vista de cima) |
| Mouse | Olhar ao redor |
| `Shift` | Correr |
| `E` | Abrir / fechar a porta mais próxima |
| `T` | Alternar entre primeira pessoa e vista de cima |
| `Esc` | Soltar o cursor para usar o painel de acabamentos |
| Roda do mouse / Duplo clique | Zoom e ir até o ponto (na vista de cima) |

## Estrutura do projeto

```text
.
├── index.html                    # Página principal e import map do Three.js
├── favicon.svg                   # Ícone do site
├── css/
│   └── style.css                 # Estilos da interface (HUD, overlay e painel)
├── js/
│   └── main.js                   # Cena 3D, texturas procedurais, controles e UI
├── .nojekyll                     # Desativa processamento Jekyll no GitHub Pages
└── .github/
    └── workflows/
        └── deploy.yml            # Deploy automático para o GitHub Pages
```

## Rodar localmente

Por usar ES Modules (`<script type="module">`), abra o projeto através de um servidor HTTP local (em vez de abrir o `index.html` direto via `file://`):

```bash
# Com Python
python -m http.server 8000

# Ou com Node.js
npx serve .
```

Depois acesse `http://localhost:8000`.

## Como publicar no GitHub Pages

1. Crie um repositório vazio no GitHub (por exemplo, `casa-3d`).
2. Conecte este projeto ao repositório e envie a branch `main`:

```bash
git remote add origin https://github.com/<seu-usuario>/<seu-repositorio>.git
git push -u origin main
```

3. No GitHub, acesse **Settings → Pages**:
   - Em **Build and deployment → Source**, selecione **GitHub Actions** (o workflow `.github/workflows/deploy.yml` publicará automaticamente a cada push na `main`).
   - *Alternativa*: selecione **Deploy from a branch**, escolha `main` e `/ (root)`.
4. Em poucos segundos, o site estará disponível em `https://<seu-usuario>.github.io/<seu-repositorio>/`.
