<p align="center">
  <img src="icons/icon-512.png" width="128" alt="Ícone da Vitas">
</p>

<h1 align="center">Vitas</h1>

<p align="center">
  Registo de consumos, manutenções e prazos do teu carro.<br>
  Uma web app (PWA) com design ao estilo iOS que se instala no iPhone sem passar pela App Store, com conta opcional para sincronizar os dados.
</p>

---

## O que faz

- **Vários carros:** nome, marca, modelo, matrícula, ano, combustível, capacidade do depósito, quilómetros e data da 1.ª matrícula.
- **Consumos:** registas cada abastecimento (data, km, posto, litros, preço por litro e total). Basta preencher dois destes três valores e o terceiro é calculado. A app mostra:
  - consumo médio e último consumo em **L/100 km**
  - custo por 100 km, gasto do mês, total gasto, preço médio por litro e km registados
  - gráfico do consumo por atesto e gráfico dos gastos mensais (combustível + manutenção)
- **Manutenção:** revisões, óleo e filtros, pneus, travões, bateria, reparações e outros, com custo, km e oficina. Mostra os totais por categoria e o custo total do carro.
- **Lembretes:** inspeção, IUC, seguro, revisão ou outro, com contagem dos dias que faltam.
  - Ao criar um carro com a data da 1.ª matrícula, a app sugere logo a **próxima inspeção** e o **mês do IUC**.
  - **Calendário:** exporta os lembretes para o Calendário do iPhone, com alertas 7 dias antes e na véspera.
  - **Notificações:** com a app instalada, avisa-te quando a abres e há um prazo nos próximos 7 dias.
  - Ao marcar um lembrete como “Feito”, ele passa automaticamente para a data seguinte (todos os anos ou de 2 em 2).
- **Cópia de segurança:** exporta e restaura todos os dados num ficheiro `.json`.
- **Conta opcional** (email + password) para guardar os dados na cloud e recuperá-los noutro telemóvel.
- **Modo claro e escuro**, funciona **offline** e não tem anúncios.

## Como se calcula o consumo

A app usa o **método do depósito cheio**, que é o mais fiável:

1. Ativa “Depósito cheio” sempre que atestares.
2. Entre dois atestos, a app soma os litros metidos (incluindo abastecimentos parciais pelo meio) e divide pelos km percorridos.

Por isso precisas de pelo menos **dois atestos** para ver o primeiro valor.

## Regras portuguesas usadas

- **Inspeção (ligeiros de passageiros):** a primeira é 4 anos após a 1.ª matrícula, depois de 2 em 2 anos até aos 8 anos, e a partir daí todos os anos. A data é uma **estimativa**: confirma no teu último certificado de inspeção.
- **IUC:** paga-se no mês de aniversário da matrícula. O lembrete fica para o último dia desse mês.

## Conta e onde ficam os dados

A Vitas é **local-first**: os dados vivem sempre no telemóvel, por isso a app funciona sem internet. Usar conta é **opcional**:

- **Sem conta:** os dados ficam só no telemóvel (`localStorage`).
- **Com conta (email + password):** os dados são também sincronizados com o [Supabase](https://supabase.com). Se apagares a app, mudares de telemóvel ou usares dois aparelhos, basta entrares para teres tudo de volta.

| Situação | Sem conta | Com conta |
|---|---|---|
| Atualização da app | ✅ Mantém | ✅ Mantém |
| Apagar e reinstalar a app | ❌ Perde (usa a cópia de segurança) | ✅ Recupera ao entrar |
| Usar noutro telemóvel | Só com o ficheiro de cópia | ✅ Automático |

Também há sempre a opção **Garagem → Exportar cópia**, que gera um ficheiro `.json` para guardar no iCloud Drive.

### Como funciona a sincronização

- Cada utilizador tem **uma linha** na tabela `user_data`, com todos os dados em JSON.
- As alterações são enviadas 1,5 s depois de guardares. A app também sincroniza quando abre e quando volta a ter rede.
- Se o mesmo utilizador mudar dados em dois aparelhos sem rede, os registos são **juntados** pelo id.
- As regras **RLS** garantem que cada pessoa só lê e escreve a própria linha.

### Configurar o Supabase (já está feito para este projeto)

1. Cria um projeto no Supabase com RLS ativo.
2. No **SQL Editor**, cria a tabela e as regras:

```sql
create table public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;
grant select, insert, update, delete on public.user_data to authenticated;
create policy "ver os meus dados" on public.user_data for select to authenticated using ((select auth.uid()) = user_id);
create policy "criar os meus dados" on public.user_data for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "editar os meus dados" on public.user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar os meus dados" on public.user_data for delete to authenticated using ((select auth.uid()) = user_id);
```

3. Em `js/config.js`, preenche o **Project URL** e a **publishable key** (`sb_publishable_...`). Estes valores são públicos. **Nunca** ponhas no código a *secret key* nem a password da base de dados.
4. Em **Authentication → URL Configuration**, põe o link da app (GitHub Pages) em **Site URL** e em **Redirect URLs**. É para lá que levam os emails de confirmação e de recuperação de password.

> **Plano grátis:** o Supabase pausa projetos sem atividade durante 7 dias. Os dados não se perdem (retomas no dashboard) e a app continua a funcionar com os dados locais entretanto.

## Instalar no iPhone

1. Abre o link da app no **Safari**.
2. Toca em **Partilhar** (o quadrado com a seta para cima).
3. Escolhe **“Adicionar ao ecrã principal”**.
4. Abre a Vitas pelo ícone. Fica em ecrã inteiro, como uma app normal.

Para partilhar com amigos, basta enviares-lhes o link.

## Publicar (GitHub Pages, grátis)

A app é só HTML, CSS e JavaScript, sem passo de *build*.

1. Faz push para o GitHub.
2. No repositório, vai a **Settings → Pages**.
3. Em *Source* escolhe **Deploy from a branch**, depois a branch `main` e a pasta `/ (root)`.
4. Ao fim de um minuto, a app fica disponível em `https://<o-teu-utilizador>.github.io/Vitas/`.

Sempre que mudares ficheiros, **aumenta a versão** em `sw.js` (`const CACHE = 'vitas-v2'`, etc.) para os telemóveis apanharem a nova versão.

## Correr localmente

```bash
cd Vitas
python3 -m http.server 8000
# abre http://localhost:8000
```

Para testar no iPhone na mesma rede Wi-Fi, abre `http://<ip-do-mac>:8000`. O service worker e as notificações só funcionam em HTTPS (ou em `localhost`), por isso testa essas partes depois de publicares no GitHub Pages.

## Estrutura

```
Vitas/
├── index.html            # página única da app
├── manifest.webmanifest  # nome, ícones e cores para instalar como app
├── sw.js                 # service worker (offline + atualizações)
├── css/style.css         # design ao estilo iOS (vidro, modo escuro)
├── js/
│   ├── app.js            # interface, separadores e formulários
│   ├── store.js          # gravar e ler dados (localStorage)
│   ├── sync.js           # login e sincronização com o Supabase
│   ├── config.js         # URL e chave pública do Supabase
│   ├── vendor/supabase.js# biblioteca supabase-js (cópia local, funciona offline)
│   ├── utils.js          # formatação, consumos, regras PT, calendário .ics
│   └── icons.js          # ícones SVG
└── icons/                # ícone da app (jipe vermelho) em SVG e PNG
```

## Limitações conhecidas

- **Notificações no iPhone:** só funcionam com a app instalada no ecrã principal (iOS 16.4 ou mais recente). Sem servidor, o aviso aparece quando abres a app. Para alertas garantidos, usa o botão **Calendário**.
- **Exportar para o Calendário:** no iPhone abre o ecrã “Adicionar ao Calendário”. Se não abrir dentro da app instalada, experimenta no Safari.
- **Liquid Glass:** o visual é imitado com CSS (`backdrop-filter`). Não usa as APIs nativas da Apple, que só existem em apps nativas.

---

Feito por Gonçalo Matias.
