# Regras Oficiais de Desenvolvimento — Plataforma ISAAC

## Protocolo Oficial: Fila do Builder (Gestão do Projeto ⇄ Antigravity)

Sempre que o usuário pedir para consultar as demandas da equipe, verificar a **Fila do Builder**, analisar um resumo da **Gestão do Projeto** ou mencionar uma diretiva (ex.: `#001`):

1. **Consulta autorizada:** utilize `node backend/scripts/builderBacklogCli.mjs list` e `node backend/scripts/builderBacklogCli.mjs show <numero>` (e a skill `.agents/skills/isaac-team-backlog/SKILL.md`).
2. **Estudo obrigatório antes de alterar qualquer arquivo de código:**
   - Leia o resumo da equipe e todo o histórico da discussão vinculada.
   - Inspecione os arquivos do código-fonte impactados **sem editar nada ainda**.
   - Registre o estudo técnico na diretiva (`node backend/scripts/builderBacklogCli.mjs record-study ...`) e apresente obrigatoriamente ao usuário:
     1. **Como aplicar a mudança** (arquivos, rotas, banco e estratégia técnica)
     2. **Lados Positivos** (ganhos de UX, negócio, segurança ou performance)
     3. **Lados Negativos / Riscos** (impactos colaterais, manutenção e cuidados)
     4. **Grau de Dificuldade** (`Baixo`, `Médio` ou `Alto`)
     5. **Pedido explícito de aprovação** antes de implementar qualquer código.
3. **Execução e fechamento do ciclo:**
   - Somente após aprovação explícita do usuário, implemente, valide sintaxe/build (`node --check` e `npm run build`), publique se solicitado e execute `node backend/scripts/builderBacklogCli.mjs complete <numero> --notes "..."` para marcar a entrega e avisar a equipe na discussão.

## Regras Permanentes do Projeto

- **Terminologia oficial:** utilizar sempre **"Plataforma ISAAC"** / **"Plataforma"** (nunca `"Mentoria"`, nunca `"Paltaforma"`).
- **Segurança no Easypanel:** **NUNCA** reiniciar, editar ou alterar o serviço `supabaseisaac`; implantações web afetam apenas o serviço `issac` no projeto `izaque`.
- **Proteção de conta Super Admin:** nunca excluir ou derrubar a sessão da conta `edsonmanoel2012@gmail.com`.
- **Higiene Git:** nunca adicionar ao commit a pasta `"Imagens de modelo e criativos/"` nem arquivos `.env*` / segredos.
