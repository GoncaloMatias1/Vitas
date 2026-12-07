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


| Situação | Sem conta | Com conta |
|---|---|---|
| Atualização da app | ✅ Mantém os dados | ✅ Mantém os dados |
| Apagar e reinstalar | ❌ Só com cópia de segurança | ✅ Recupera ao entrar |
| Outro telemóvel | ❌ Só com cópia de segurança | ✅ Automático |


## Limitações

- **Notificações no iPhone:** só funcionam com a app instalada no ecrã principal (iOS 16.4 ou mais recente). Sem servidor de push, o aviso aparece ao abrir a app. Para alertas garantidos, usa a exportação para o calendário.
---

<p align="center">Feito por <a href="https://github.com/GoncaloMatias1">Gonçalo Matias</a></p>
