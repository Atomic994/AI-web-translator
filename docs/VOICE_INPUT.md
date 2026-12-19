# 网页文字翻译的语音输入

Server 版在原文框下方提供麦克风。点「语音输入」查看实际处理方，再点「开始录音」。点「停止并识别」后，文字会回填到光标。录音期间如果原文或语言已变更，可先预览，再选择追加或替换。检查、编辑原文后点「翻译」。录音、转写及复核期间，自动翻译暂停。

自动停止的录音会等待「提交识别」。切到后台、离开页面、登出或取消会释放音轨并丢弃本次录音和迟到结果。已经发出的上游请求可能已开始处理或计费。遇到权限问题，可从浏览器站点设置开启麦克风，或继续打字。在 Local 个人版，点原文框后使用系统键盘听写，例如 iPhone 键盘上的麦克风。识别由系统键盘及其设置决定。

## 配置服务器

1. 使用 HTTPS 打开 Server 站点，在「站点管理 → 语音识别」添加配置。全新或升级后的站点默认关闭，保存配置不会启用。
2. 选择「自建兼容服务 / New API」，填写以 `/v1` 结尾的基址或完整的 `/v1/audio/transcriptions` 地址。地址可以有反代路径前缀。填写上游实际提供的模型 ID。有上游鉴权时只在此处填写密钥。用 New API 转发时填 **New API 签发的客户端 Key**，在 New API 渠道另外设置自建上游的凭据。
3. 选择真实的处理类型。转发网关建议填写已知的最终处理方。留空时，网站会显示最终处理方未知。网关预选「在浏览器内转换为 WAV」，以兼容拒绝 WebM 的版本，例如本次实测的 New API v1.0.0‑rc.53。转换只在内存内进行，每段仍只向上游发送一次。兼容接口默认只发送 `file` 和 `model`。确认上游接收 `language` 后再启用语言提示。上游确实接收 `yue` 时可勾选粤语提示，并用粤语样本听写验收。
4. 先点「测试合成音频」。这会向所选服务提交仓库附带的合成英语样本，可能产生费用。核对收到的文字，再把配置设为当前服务。可保存其他配置，随时切换或关闭。编辑当前配置前，先停用或切换到另一配置。
5. 普通用户使用管理员启用的单一配置，无需填写密钥。简体和繁体中文选择会向支持的 ASR 发送同一个中文语言提示，粤语使用独立提示。转写保留服务返回的字形，用户可在原文框校正。

### 自建直连与 New API

先在 oMLX 加载 Qwen3-ASR‑1.7B MLX 或 Whisper Large V3 Turbo MLX。用实际列出的模型 ID，在 TransStack 配置 oMLX 的 HTTPS 入口并执行一次合成音频测试。不要只测模型列表或文本聊天。然后另建一条 New API 配置，使用同样的录音、模型和语言做对照。给 New API 渠道及客户端 Token 开通对应模型和分组，并核对模型映射与转发记录。TransStack 两条配置均使用同一个 multipart 协议。

可先从同一条受保护的网络验收直连协议。合成英语 WAV 位于 `public/voice-test.wav`，其他样本及格式说明位于 [语音样本](../tests/fixtures/speech/README.md)。如自建服务有鉴权，在命令中添加上游服务的 Bearer 凭据。

```sh
curl --fail-with-body "$ASR_BASE_URL/audio/transcriptions" \
  -F "model=$ASR_MODEL" \
  -F "file=@public/voice-test.wav;type=audio/wav"
```

将 `ASR_BASE_URL` 设为止于 `/v1` 的受保护地址。再用 New API 地址和它签发的 Key 对同一文件执行测试，比较 HTTP 状态、返回文字和耗时。浏览器端还要覆盖从录音到回填的完整路径。 [oMLX 接口](https://github.com/jundot/omlx/blob/v0.8.5/README.md#api-compatibility) · [New API 转写接口](https://docs.newapi.ai/en/docs/api/ai-model/audio/openai/createtranscription)

### 可选厂商

| 服务 | 传输与配置 |
| --- | --- |
| OpenAI GPT‑Transcribe | 固定 OpenAI 转写端点，Bearer、multipart，显式原文语种以 `languages[]` 传递。自建 Whisper 配置独立。 [接口](https://developers.openai.com/api/docs/guides/speech-to-text) |
| Mistral Voxtral Mini Transcribe 3 | 固定 Mistral 转写端点，Bearer、multipart，模型 `voxtral-mini-transcribe-3-0`，只发送 Mistral 列出的两字母语言提示。该路线先在浏览器内存转换成 WAV。 [接口](https://docs.mistral.ai/studio/audio/speech-to-text/transcribe-files) · [模型](https://docs.mistral.ai/models/voxtral-mini-transcribe-3-0) |
| ElevenLabs Scribe v3 | 固定 `/v1/speech-to-text`，`xi-api-key`、`model_id=scribe_v3` 和可选 `language_code`。符合资格的 Enterprise 账户可显式启用 `enable_logging=false`，其余账户按当前服务条款处理。 [接口](https://elevenlabs.io/docs/api-reference/speech-to-text/convert) |
| 腾讯云一句话识别 | 服务端用 SecretId 和 SecretKey 执行 TC3 签名。浏览器在内存中将录音转换为 16 kHz 单声道 PCM WAV，再由服务器发送 JSON 中的 Base64 字节，受腾讯云编码后 3 MB 上限约束。需要显式选择原文语种。中文与粤语分别选择 `16k_zh`、`16k_yue`，粤语实际质量待实网样本验证。 [接口](https://cloud.tencent.com/document/api/1093/35646) |

四家云端预设均为手动配置、手动启用。费率、区域、账户权限、保留期和旧 OpenAI 模型停用时间应在接入时核对各厂商文档。备用优先级为 P1 Deepgram Nova‑3（预录音频二进制，优先）、P1 阿里云百炼（JSON Data URI）、P1 百度短语音（版本相关鉴权和规格）、P1 Google Chirp 3（区域识别器、同步 Recognize、IAM）及 P2 AssemblyAI（上传、任务提交和轮询，需先核对留存与取消协议）。这些条目目前仅供评估。

## 页面接口

页面先通过会话读取 `GET /api/speech/status`，得到当前服务的公开能力与配置修订号。确认录音后，`POST /api/speech/transcribe` 上传音频字节，附带实际的 `Content-Type`、`X-Speech-Language` 和 `X-Speech-Revision`。服务器按当前服务的协议和出站限制转发，兼容接口的上游请求为 multipart。网站接口返回 `text` 和服务可确认的可选 `language`。管理员配置与样例测试入口位于 `/api/admin/speech`。

## Docker、Workers 和回滚

- Docker Server 启动时应用 SQLite 迁移。站点使用受信任的 HTTPS 证书，`PUBLIC_ORIGIN` 和浏览器地址一致。保留已有 `PROVIDER_MASTER_KEY`。专门为 `/api/speech/` 和 `/api/admin/speech/` 放行最多 5 MiB 的音频请求，关闭请求落盘缓冲、缓存和请求体日志。上游是内网时，用 `ALLOWED_PRIVATE_UPSTREAMS` 列出实际精确 origin，`127.0.0.1` 在容器中指容器自身。
- Workers 使用 `0017_speech.sql`。部署前对目标 D1 应用迁移，保存并确认 `PROVIDER_MASTER_KEY`。在「站点管理 → 可信域名」添加可从 Worker 到达且有鉴权的 HTTPS origin，或按部署约定配置 `UPSTREAM_ORIGINS`。家庭 Mac 使用受保护的网关或隧道，Worker 需要能实际访问其 HTTPS 入口。
- 服务端验证音频容器、单音轨、编码、可读音频包和实读大小。支持 AAC-LC 的 MP4、Opus 的 WebM/Ogg 和 16 bit PCM WAV。单次最多 30 秒、5 MiB，每账号每分钟八次，同一账号最多一个进行中请求，每站同时最多四个。另有站点总频率限制，上游最多等待 50 秒。上游失败后可由用户主动重试；服务不会自动切换或重发。
- 录音和未提交的转写只用于当前会话，TransStack 不写入文件、数据库、浏览器持久存储、缓存、历史或日志。短期保留最少限流元数据。管理员密钥加密保存，普通用户只收到处理方、模型和路由状态。经用户主动翻译后，所用原文和译文沿用账号的历史设置。
- 回滚时在「站点管理 → 语音识别」关闭当前服务即可保留配置。若回退应用镜像或 Worker 代码，保留数据库和加密主密钥。两种部署步骤见 [部署手册](DEPLOYMENT.md)。

本项目用 [Mediabunny](https://mediabunny.dev/guide/reading-media-files) 解析媒体容器和音频包，Docker 和 Worker 共用。编解码格式协商使用 [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static)。
