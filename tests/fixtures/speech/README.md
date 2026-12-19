# 语音验收样本

- `public/voice-test.wav` 由 Windows Microsoft Zira Desktop 离线合成 “Do you eat tonight?”，16 kHz 单声道 16 bit PCM。管理页只会在点击测试并确认后上传该公开样本。
- `english-fragmented.m4a`、`english.webm`、`english.ogg` 由该 WAV 经 FFmpeg 7.1.1 转码。MP4 使用 AAC-LC 与 `empty_moov+frag_keyframe+default_base_moof`，覆盖 Safari 常见容器组合。它是合成录音容器样本。
- 普通话、粤语、法语、德语和含型号数字的短句由离线 eSpeak NG 1.51 合成，保留其原始 WAV。它们用于对照转写能力和暴露失真，合成发音与人声存在差异。
- `mandarin-sapi.wav` 是同一句普通话的另一份离线合成样本，使用 Microsoft Huihui Desktop，16 kHz 单声道 16 bit PCM。
- `mandarin-english.wav` 拼接普通话 Huihui 与英语 Zira 两份样本，用于检查自动语种和中英混说。
- 另用 Justinrleung 公开发布的粤语人声「你好」进行验收。原始 Ogg Opus 以 CC BY-SA 3.0 授权，验收直接使用原文件。 [原音频及作者](https://commons.wikimedia.org/wiki/File:Zh-yue-%E4%BD%A0%E5%A5%BD.opus) · [许可证](https://creativecommons.org/licenses/by-sa/3.0/)

| 文件 | 内容 |
| --- | --- |
| `mandarin.wav` | 您好。今晚你吃饭吗？ |
| `cantonese.wav` | 你好。今晚你食唔食飯呀？ |
| `french.wav` | On mange ensemble ce soir ? |
| `german.wav` | Essen wir heute Abend zusammen? |
| `mixed.wav` | Model E27, 220 to 240 volts, LS325. |
