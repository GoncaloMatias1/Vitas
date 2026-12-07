<p align="center">
  <img src="icons/icon-512.png" width="120" alt="Ícone da Vitas">
</p>

<h1 align="center">Vitas</h1>

<p align="center">
  Uma app para registar os consumos, as manutenções e os prazos do carro.<br>
  Funciona em iPhone, iPad e Android, instala-se a partir do browser e não precisa da App Store nem da Play Store.
</p>

<p align="center">
  <img src="docs/screenshots/carro.png" width="200" alt="Separador Carro">
  <img src="docs/screenshots/consumos.png" width="200" alt="Separador Consumos">
  <img src="docs/screenshots/lembretes.png" width="200" alt="Separador Lembretes">
  <img src="docs/screenshots/carro-escuro.png" width="200" alt="Modo escuro">
</p>

---

## Sobre

A Vitas é uma **Progressive Web App (PWA)** feita para quem quer saber quanto gasta o carro e não quer falhar a inspeção, o IUC ou o pagamento do seguro. O visual segue o estilo do iOS, com cartões de vidro desfocado, barra de separadores flutuante e modo escuro.

O nome e o ícone vêm de um Suzuki Vitara vermelho, o carro que deu origem à app.

## Funcionalidades

### 🚙 Carro
- Vários carros por conta, com ficha completa: marca, modelo, versão, matrícula, ano, cor, categoria, combustível, depósito, potência, cilindrada, caixa, tração, portas, lugares, peso, medida dos pneus, óleo do motor, emissões, norma Euro e n.º de quadro. Todos os campos são opcionais.
- Foto do carro escolhida da galeria. É recortada e reduzida automaticamente.
- Resumo rápido: quilómetros, consumo médio, gasto total e custo por km.
- Próximos prazos (inspeção, IUC, seguro e revisão) num só sítio.
- Dados do seguro: seguradora, apólice, valor e periodicidade de pagamento.

### ⛽ Consumos
- Registo de cada abastecimento: data, km, posto, litros, preço por litro e total. Preenchendo dois destes três valores, o terceiro é calculado.
- Consumo médio e último consumo em **L/100 km**, custo por 100 km, gasto do mês e preço médio.
- Gráficos do consumo em cada atesto, da **evolução do preço** (uma linha por tipo, por exemplo normal e aditivado) e dos gastos mensais. Desliza-se para o lado para ver todo o histórico.

### ⚡ Elétricos e híbridos plug-in
- Na ficha do carro escolhe-se a energia: combustível, **híbrido plug-in** ou **elétrico**, com a capacidade da bateria e a autonomia.
- Registo de carregamentos: kWh, preço por kWh, total (ou grátis), tipo (casa, posto AC, carregamento rápido DC, trabalho) e local.
- Percentagem da bateria antes e depois de carregar (opcional). Se não souberes os kWh, são calculados a partir da capacidade.
- Consumo em **kWh/100 km** e custo por 100 km. Nos híbridos plug-in, combustível e eletricidade são contados em separado.
- Os elétricos não recebem lembrete de IUC, porque estão isentos.

### 🔧 Manutenção
- Revisões, óleo e filtros, pneus, travões, bateria, reparações e outros, com custo, km e oficina.
- Totais por categoria e custo total do carro.

### 🔔 Lembretes
- Inspeção, IUC, seguro, revisão ou outro, com contagem dos dias que faltam.
- Repetição mensal, trimestral, semestral, anual ou de 2 em 2 anos. Ao marcar "Feito", o lembrete passa sozinho para a data seguinte.
- Datas sugeridas automaticamente:
  - **Inspeção:** ligeiros de passageiros fazem a primeira aos 4 anos, depois de 2 em 2 anos até aos 8, e a partir daí todos os anos.
    Ligeiros de mercadorias fazem a primeira aos 2 anos e depois todos os anos.
  - **IUC:** paga-se no mês de aniversário da matrícula.
  - **Seguro:** a partir da data do próximo pagamento indicada na ficha do carro.
- Exportação para o calendário do telemóvel (`.ics`), com alertas 7 dias antes e na véspera.
- Notificações quando a app é aberta e há um prazo nos próximos 7 dias.

### 👥 Amigos
- Cada conta tem um **nome de utilizador** (@nome) para ser encontrada.
- Pedidos de amizade: enviar, aceitar, recusar e remover.
- Em cada carro escolhe-se se é partilhado e o quê: foto, matrícula, ficha técnica, quilómetros, consumo médio e gastos. Abastecimentos, manutenções, lembretes e seguro nunca são partilhados.
- Os amigos veem os carros partilhados num cartão só de leitura. As regras da base de dados garantem que mais ninguém os vê.

### 👤 Conta e dados
- Conta opcional com email e password. Os dados ficam sincronizados e recuperam-se em qualquer aparelho.
- Funciona sem internet. As alterações são enviadas quando houver ligação.
- Exportar e restaurar uma cópia de segurança em `.json`.

## Como é calculado o consumo

A Vitas usa o **método do atesto**, o mais fiável para medir consumos reais.

Quando se enche o depósito **até cima**, os litros que entram são exatamente o combustível gasto desde o atesto anterior. Não importa se o depósito estava na reserva, a meio ou quase cheio.

> **Exemplo:** num depósito de 42 L, se o carro chega à reserva e leva 32 L até encher, então gastou 32 L desde o último atesto. Com 400 km percorridos, o consumo é 32 ÷ 400 × 100 = **8,0 L/100 km**.

- **Abastecimento parcial** (por exemplo, 5 L ou 20 €): fica guardado e os litros somam-se ao próximo atesto. Se meteres 5 L e depois atestares com 30 L, o troço conta 35 L sobre todos os km feitos desde o atesto anterior.
- **Abastecimento esquecido:** a opção "Falta registar o anterior" recomeça o cálculo, para esse troço não estragar a média. Isto vale também para a estimativa.
- **Antes do segundo atesto:** é mostrada uma estimativa (≈) com base em todos os registos.

### E nos elétricos?

Há duas formas de calcular, e a app escolhe a melhor conforme os dados que tiver:

1. **Pela percentagem da bateria** (mais exato): com a capacidade da bateria e o "de X% a Y%" de cada carregamento, a energia gasta entre dois carregamentos é `capacidade × (Y% do anterior − X% do atual)`.
   > Exemplo: bateria de 60 kWh. Carregaste até 80%, andaste 250 km e voltaste a ligar com 30%. Gastaste 60 × 50% = 30 kWh, ou seja, **12 kWh/100 km**.
2. **Como num atesto:** se carregas sempre até ao mesmo nível (por exemplo, 80%), os kWh que entram são o que o carro gastou desde o carregamento anterior.

## Instalar

Abre o link da app e adiciona-a ao ecrã principal:

| iPhone / iPad | Android |
|---|---|
| 1. Abrir no **Safari** | 1. Abrir no **Chrome** |
| 2. Tocar em **Partilhar** | 2. Tocar no menu **⋮** |
| 3. **Adicionar ao ecrã principal** | 3. **Instalar app** |

A partir daí abre em ecrã inteiro, como uma app normal. As atualizações chegam sozinhas: não é preciso reinstalar.

<p align="center">
  <img src="docs/screenshots/ipad.png" width="720" alt="Vitas no iPad">
</p>

## Privacidade e dados

- **Sem conta:** os dados ficam apenas no aparelho (`localStorage`).
- **Com conta:** os dados também são guardados no [Supabase](https://supabase.com), numa linha por utilizador. As regras de **Row Level Security** impedem que alguém veja os dados de outra pessoa.
- **Amigos:** só recebem um resumo do carro, com os campos que o dono escolheu partilhar, e só se a amizade tiver sido aceite.
- Não há anúncios, rastreio nem partilha de dados com terceiros.
- Qualquer pessoa pode **exportar** os seus dados (Perfil → Exportar cópia) e **apagar a conta** com tudo o que está na cloud (Perfil → Apagar conta).
- Política de privacidade completa: [privacidade.html](privacidade.html).

| Situação | Sem conta | Com conta |
|---|---|---|
| Atualização da app | ✅ Mantém os dados | ✅ Mantém os dados |
| Apagar e reinstalar | ❌ Só com cópia de segurança | ✅ Recupera ao entrar |
| Outro telemóvel | ❌ Só com cópia de segurança | ✅ Automático |

## Tecnologia

- HTML, CSS e JavaScript (ES modules), **sem frameworks nem passo de build**
- Service worker para funcionar offline e atualizar sozinha
- [Supabase](https://supabase.com) (Auth + Postgres) para contas e sincronização, através do [`supabase-js`](https://github.com/supabase/supabase-js), incluído no repositório
- Alojamento estático no GitHub Pages

### Estrutura

```
├── index.html               página única da app
├── manifest.webmanifest     nome, ícones e cores para instalar
├── sw.js                    service worker (offline e atualizações)
├── css/style.css            estilos (iOS, modo escuro, telemóvel/tablet)
├── js/
│   ├── app.js               interface, separadores e formulários
│   ├── store.js             armazenamento local
│   ├── sync.js              login e sincronização com o Supabase
│   ├── social.js            amigos e carros partilhados
│   ├── config.js            URL e chave pública do Supabase
│   ├── utils.js             formatação, consumos, regras PT e calendário
│   ├── icons.js             ícones SVG
│   └── vendor/supabase.js   biblioteca supabase-js
├── supabase/schema.sql      tabela e regras de segurança
├── .github/workflows/       tarefa que evita a pausa do Supabase
├── icons/                   ícone da app
└── docs/screenshots/        imagens deste README
```

## Desenvolvimento

### Correr localmente

```bash
git clone https://github.com/GoncaloMatias1/Vitas.git
cd Vitas
python3 -m http.server 8000
# abrir http://localhost:8000
```

O service worker e as notificações precisam de HTTPS (ou `localhost`).

### Usar o teu próprio Supabase

1. Cria um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, corre o ficheiro [`supabase/schema.sql`](supabase/schema.sql).
3. Em `js/config.js`, coloca o **Project URL** e a **publishable key**. Estes dois valores são públicos por natureza. A *secret key* e a password da base de dados **nunca** devem ir para o código.
4. Em **Authentication → URL Configuration**, adiciona o endereço da app a **Site URL** e **Redirect URLs**.
5. No workflow `.github/workflows/keepalive.yml`, troca o URL e a chave pelos teus.

### Publicar

O site é estático. No GitHub: **Settings → Pages →** branch `main`, pasta `/ (root)`.

Ao publicar uma nova versão, aumenta o número em `sw.js` (`const CACHE = 'vitas-vN'`), para os aparelhos descartarem a cache antiga.

## Limitações

- **Notificações no iPhone:** só funcionam com a app instalada no ecrã principal (iOS 16.4 ou mais recente). Sem servidor de push, o aviso aparece ao abrir a app. Para alertas garantidos, usa a exportação para o calendário.
- **Plano grátis do Supabase:** os projetos são pausados após 7 dias sem atividade. O workflow `keepalive` evita isso. Se acontecer, os dados mantêm-se e o projeto retoma-se no dashboard.
- **Efeito de vidro:** é feito com CSS (`backdrop-filter`), não com as APIs nativas da Apple.

---

<p align="center">Feito por <a href="https://github.com/GoncaloMatias1">Gonçalo Matias</a></p>
