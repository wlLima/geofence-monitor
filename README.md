# Geofence Monitor

Monitora cercas virtuais a partir da telemetria de posições recebida via Kafka. Para cada
dispositivo, detecta a entrada e a saída da área configurada e registra cada transição em
`movimentacoes.csv`.

## Requisitos

- Node.js 26 LTS (TypeScript executado nativamente, sem etapa de build).
- Acesso ao broker Kafka: certificado e chave do cliente e id do grupo, fornecidos
  individualmente. Sem eles a aplicação não conecta.
- `openssl`: só se precisar extrair a CA do broker (ver [Pasta `certs/`](#pasta-certs)).

## Como executar

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie o `.env` a partir do exemplo:

   ```bash
   cp .env.example .env               # bash / Linux / macOS
   Copy-Item .env.example .env        # PowerShell (Windows)
   ```

   Preencha `KAFKA_BROKER` com o endereço do broker (`host:porta`), informado junto com o acesso.
   Os demais valores do exemplo já apontam para os nomes de arquivo esperados em `certs/`.

3. Coloque os quatro arquivos de acesso em `certs/` (ver [Pasta `certs/`](#pasta-certs)).

4. (Opcional) Confira se está tudo certo sem conectar ao broker:

   ```bash
   npm run check
   ```

5. Inicie a aplicação:

   ```bash
   npm start
   ```

   Saída esperada no console:

   ```text
   2026-12-10T12:00:00.000Z INFO  2 áreas carregadas
   2026-12-10T12:00:00.010Z INFO  conectando a <host:porta> | tópico new-location-received
   2026-12-10T12:00:02.500Z INFO  SHP-002 | placa SHP-0002 | (-12.9783002, -38.454799) | FORA de Salvador Shopping
   2026-12-10T12:05:10.120Z >>>>> ENTRADA | SHP-002 | Salvador Shopping | permaneceu FORA por 5m 07s
   ```

   Cada mensagem gera uma linha `INFO`; as transições aparecem com `>>>>>` e são gravadas em
   `movimentacoes.csv`, criado na primeira transição. Avisos (`WARN`) indicam mensagens
   descartadas ou fora de ordem e não interrompem o consumo.

6. Para encerrar, pressione **Ctrl+C**. A aplicação registra `encerrando (SIGINT)` e `encerrado`.

Se algo estiver faltando (variável, arquivo de certificado, arquivo de áreas), a aplicação lista
os problemas e encerra antes de conectar.

## Configuração

### Pasta `certs/`

A pasta `certs/` vai vazia no repositório: o conteúdo é individual e nunca é versionado (o
`.gitignore` ignora tudo nela, menos o `.gitkeep`). Antes de rodar, coloque nela:

| Arquivo           | Conteúdo                                            | Variável no `.env`    |
| ----------------- | --------------------------------------------------- | --------------------- |
| `user.crt`        | Certificado do cliente, fornecido com o acesso      | `CERT_CLIENT_PATH`    |
| `user.key`        | Chave privada do cliente, fornecida com o acesso    | `CERT_KEY_PATH`       |
| `cluster-ca.crt`  | CA que assinou o certificado do broker (ver abaixo) | `CERT_CA_PATH`        |
| `grupo-kafka.txt` | Id do grupo do consumidor, em uma linha             | `KAFKA_GROUP_ID_FILE` |

Os nomes são os do `.env.example`; se usar outros, ajuste as variáveis.

**Sobre o `cluster-ca.crt`:** alguns clusters Kafka usam duas CAs, uma para clientes e outra para
o cluster. A que vem junto com o certificado do cliente pode ser a _clients CA_, que não valida o
broker e gera o erro `self-signed certificate in certificate chain`. O necessário é a _cluster
CA_. Se ela não vier no pacote de acesso, peça a "cluster CA do broker" a quem forneceu o acesso
ou extraia o último certificado da cadeia enviada pelo servidor:

```bash
openssl s_client -connect <host:porta> -showcerts </dev/null
```

Antes de usar uma CA extraída do servidor, confira a impressão digital
(`openssl x509 -in certs/cluster-ca.crt -noout -fingerprint -sha256`) com quem forneceu o acesso.

### Arquivo de áreas

`config_areas.geojson` está versionado junto ao código apenas porque este não é um projeto em
produção: é o arquivo fornecido com o desafio, não contém segredo e é usado pelos testes. Para
usar outras áreas, aponte `AREAS_PATH` para outro arquivo, sem mudar o código. Em produção, as
áreas viriam de um cadastro (banco de dados ou API) em vez de um arquivo no repositório.

Formato esperado (o mesmo do exemplo do desafio):

- Uma `FeatureCollection` com pelo menos uma `Feature`.
- Cada feature tem `properties.identifier` (obrigatório e único), que liga a área ao campo
  `identifier` da mensagem Kafka, e `properties.area_name` (opcional; se ausente, usa o
  `identifier`). As demais propriedades (`stroke`, `fill-opacity`...) são ignoradas.
- A geometria é um `Polygon`: o primeiro anel é o contorno e os seguintes, se houver, são buracos.
  Cada anel tem pelo menos 4 posições e termina igual ao começo (anel fechado).
- As coordenadas seguem o padrão GeoJSON, **`[longitude, latitude]`**, ao contrário da mensagem,
  que traz `latitude` e `longitude` em campos separados.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "identifier": "SHP-001", "area_name": "Shopping da Bahia" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [-38.466682, -12.987768],
            [-38.455036, -12.987768],
            [-38.455036, -12.978328],
            [-38.466682, -12.978328],
            [-38.466682, -12.987768]
          ]
        ]
      }
    }
  ]
}
```

Se o arquivo não seguir esse formato, a aplicação encerra antes de conectar ao Kafka e indica a
feature e o problema (por exemplo, `feature[0]: identifier ausente`).

O texto do desafio descreve a estrutura como "array de objetos contendo `id` e `area`", mas o
exemplo e o arquivo fornecidos são uma `FeatureCollection` com `properties.identifier`. Seguimos o
exemplo, que é o formato real recebido.

### Variáveis de ambiente

Obrigatórias: `KAFKA_BROKER` e uma entre `KAFKA_GROUP_ID` ou `KAFKA_GROUP_ID_FILE`. Os três
`CERT_*` são tudo ou nada (se informar um, informe os três). As demais têm padrão.

| Variável                                                    | Descrição                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `KAFKA_BROKER` (obrigatória)                                | `host:porta` do broker (vários separados por vírgula)                |
| `KAFKA_TOPIC`                                               | Tópico de posições (padrão `new-location-received`)                  |
| `KAFKA_GROUP_ID` ou `KAFKA_GROUP_ID_FILE` (uma obrigatória) | Grupo do consumidor, direto ou lido de um arquivo                    |
| `KAFKA_CLIENT_ID`                                           | Identificador do cliente Kafka (padrão `geofence-monitor`)           |
| `KAFKA_FROM_BEGINNING`                                      | `true` para ler desde o início sem offsets do grupo (padrão `false`) |
| `CERT_CA_PATH`, `CERT_CLIENT_PATH`, `CERT_KEY_PATH`         | Caminhos dos certificados                                            |
| `AREAS_PATH`                                                | GeoJSON com as áreas (padrão do projeto: `config_areas.geojson`)     |
| `OUTPUT_CSV_PATH`                                           | Arquivo CSV de saída (padrão `movimentacoes.csv`)                    |

Segredos, o id do grupo e o conteúdo dos certificados nunca devem ser versionados.

## Scripts

| Comando             | Descrição                                |
| ------------------- | ---------------------------------------- |
| `npm start`         | Executa a aplicação                      |
| `npm run dev`       | Executa em modo watch                    |
| `npm test`          | Roda os testes (`node:test`)             |
| `npm run typecheck` | Verifica os tipos com `tsc`              |
| `npm run lint`      | ESLint                                   |
| `npm run format`    | Formata com Prettier                     |
| `npm run check`     | typecheck + lint + format:check + testes |

## Como funciona

1. Carrega a configuração e as áreas (`config_areas.geojson`); erro de configuração encerra com
   código 1, sem conectar.
2. Consome as mensagens do tópico (`consumer`).
3. Valida e interpreta cada mensagem (`telemetry`); mensagens inválidas são descartadas com aviso.
4. Localiza a área do `identifier` e verifica se o ponto está dentro (`geo`).
5. Compara com o último estado do dispositivo (`tracking`) e detecta a transição.
6. Em caso de transição, destaca no log e acrescenta uma linha ao CSV (`report`).

No encerramento (Ctrl+C ou SIGTERM) o consumidor é parado e a escrita do CSV é concluída antes de
sair. Um segundo sinal força a saída.

## Estrutura de pastas

```text
src/
  config/       leitura e validação das variáveis de ambiente
  domain/       tipos compartilhados
  geo/          áreas (GeoJSON) e ponto em polígono
  kafka/        consumidor Kafka fino
  processing/   orquestra uma mensagem do começo ao fim
  report/       escrita do CSV
  shared/       log e formatação de duração
  telemetry/    validação e interpretação da mensagem
  tracking/     estado por dispositivo e detecção de transição
  index.ts      composição e ciclo de vida
test/           testes espelhando src/
certs/          certificados (vazia no repositório; ver "Pasta certs/")
```

## Formato do CSV

Colunas de `movimentacoes.csv` (o cabeçalho é escrito quando o arquivo está vazio ou não existe):

`data_hora_evento`, `identifier`, `area_name`, `device_id`, `plate`, `movimento` (ENTRADA ou
SAIDA), `estado_anterior`, `estado_atual` (DENTRO ou FORA), `inicio_estado_anterior`,
`duracao_segundos`, `duracao_formatada`, `latitude`, `longitude`.

Exemplo de linha (valores fictícios):

```csv
2026-12-07T14:32:10.000Z,SHP-002,Salvador Shopping,102,SHP-0002,ENTRADA,FORA,DENTRO,2026-12-07T13:00:00.000Z,5530,1h 32m 10s,-12.9783002,-38.454799
```

## Regras de negócio

- Ponto na borda do polígono conta como dentro.
- A primeira leitura de um dispositivo só define o estado inicial: não gera linha no CSV.
- Mensagens fora de ordem (timestamp anterior ao do estado atual) são ignoradas.
- O horário do evento é o timestamp da mensagem Kafka.
- Cada dispositivo (`identifier`) tem uma única área.

## Limitações e observações

- O estado dos dispositivos fica só em memória; reiniciar o processo perde o estado.
- As áreas são lidas de um arquivo versionado, uma vez, na inicialização; mudar uma área exige
  reiniciar. Em produção viriam de um cadastro (banco de dados ou API).
- O grupo de consumidores já tinha offsets (histórico): ao iniciar, mensagens antigas pendentes
  são processadas antes das atuais.
- Reprocessamento de backlog: após uma lacuna o grupo reprocessa o histórico (offsets
  confirmados). No replay os eventos de um dispositivo voltam 3,5 a 6 h entre partições, então
  muitos avisos de "fora de ordem" são esperados e as linhas do CSV geradas durante o replay
  podem ser inconsistentes (um evento tardio posterior a `since` pode gerar transição ou
  duração contraditória). Só os dados ao vivo são confiáveis.
- Dispositivos parados sobre a borda de uma área podem gerar pares ENTRADA/SAIDA consecutivos,
  por variações pequenas de GPS.
- No Windows com Git Bash, o comando `timeout` não entrega SIGINT ao processo; para testar o
  encerramento use Ctrl+C em um terminal real.
- Com o CSV aberto no Excel, a gravação falha; o erro é logado e o consumo continua.
