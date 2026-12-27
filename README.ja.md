# Aniwaffle TTS for SillyTavern

[English](README.md) · 日本語

SillyTavern のキャラクターごとに Aniwaffle の声を選べる拡張機能です。ワークスペースで使える Waffle のボイスを、自分でクローンした声も含めて自動で読み込みます。ボイス ID をコピーする必要はありません。好きなセリフで声を聴き比べたり、Flash・Mono・Stereo を切り替えたりできます。

## インストール

**SillyTavern 1.20.0 以降**、または [API キー付きリクエストに対応した staging ブランチ](https://docs.sillytavern.app/for-contributors/provider-integrations/#build-a-tts-provider-extension) が必要です。リリース版の **1.19.1 以前**をお使いの場合は、[標準の OpenAI Compatible で Aniwaffle を使う手順](https://aniwaffle.com/docs/ja/sillytavern?utm_source=github&utm_medium=referral&utm_campaign=integration-sillytavern-ja)をご覧ください。

1. SillyTavern で **拡張機能 → 拡張機能をインストール**（Extensions → Install extension）を開きます。
2. 次の URL を貼り付けてインストールします。

   ```text
   https://github.com/NaryaAI/SillyTavern-Aniwaffle-TTS
   ```

3. SillyTavern のページを再読み込みします。

手動でインストールする場合は、[最新版の ZIP ファイル](https://github.com/NaryaAI/SillyTavern-Aniwaffle-TTS/releases/latest/download/SillyTavern-Aniwaffle-TTS.zip)を SillyTavern の `public/scripts/extensions/third-party/` に展開します。次の場所に `manifest.json` があることを確認してから、ページを再読み込みしてください。サーバー用プラグインの追加やビルドは不要です。

```text
public/scripts/extensions/third-party/SillyTavern-Aniwaffle-TTS/manifest.json
```

## キャラクターに声を割り当てる

1. **拡張機能 → TTS** を開き、**Enabled** にチェックを入れます。**Select TTS Provider** で **Aniwaffle** を選びます。
2. [Aniwaffle の API キーを作成](https://aniwaffle.com/app/keys?utm_source=github&utm_medium=referral&utm_campaign=integration-sillytavern-ja)します。TTS 設定の **API Key** を押し、作成したキーを SillyTavern のキー管理画面で保存します。
3. **Model** でモデルを選びます。**Flash** が使える場合は、初回に自動で選択されます。表情豊かな読み上げには **Mono**、声の方向や距離を指定するには **Stereo** をお試しください。
4. **Voice preview** に試したいセリフを入力します。**Available voices** を開き、ボイス名の横にある再生ボタンを押すと、選択中のモデルで試聴できます。**試聴でもクレジットを消費します。** モデルの体験回数に上限がある場合は、試聴も回数に含まれます。[料金と利用上限](https://aniwaffle.com/docs/ja/api-reference?utm_source=github&utm_medium=referral&utm_campaign=integration-sillytavern-ja#billing)をご確認ください。
5. モデル選択欄の上にある **[Default Voice]** で共通のボイスを選びます。別の声で話してほしいキャラクターには、個別にボイスを割り当てます。新しい返答を自動で読み上げるには **Auto Generation** にチェックを入れます。

Studio でボイスを追加したら、TTS 設定の **Reload** を押してください。同名のボイスは名前の末尾にある番号や ID で見分けられます。ボイスの名前を変更したり削除したりした場合は、キャラクターへの割り当ても確認してください。

## 感情や声の位置をタグで指定する

TTS 設定で **Skip &lt;tagged&gt; blocks** のチェックを外します。**Only narrate "quotes"** がオンの場合は、タグを含めたセリフ全体を半角のダブルクォーテーション（`"`）で囲んでください。

チャットの入力欄から次のコマンドを送信すると、「おかえり！」の部分をうれしそうに読み上げます。

```text
/speak <happy>おかえり！</happy> ずっと待ってたよ。
```

次は **Stereo** を選び、ヘッドホンで聴いてみてください。「こっち。」は左の耳元から、「ここだよ。」は右の遠くから聞こえます。

```text
/speak <left:near>こっち。</left:near> <right:far>ここだよ。</right:far>
```

ほかの例は [SillyTavern 連携ガイド](https://aniwaffle.com/docs/ja/sillytavern?utm_source=github&utm_medium=referral&utm_campaign=integration-sillytavern-ja#stereo)をご覧ください。利用できるモデルやタグは[ワークスペースのプラン](https://aniwaffle.com/docs/ja/api-reference?utm_source=github&utm_medium=referral&utm_campaign=integration-sillytavern-ja#billing)によって異なります。

## API キーと送信データ

`aniwaffle.com` 用の API キーは SillyTavern のサーバーに保存されます。この拡張機能は SillyTavern のキー管理機能を使うため、キーの値を直接読み取ることはありません。

拡張機能は Aniwaffle からモデルとボイスの一覧を取得します。試聴や読み上げの際は、音声を生成するために、読み上げるテキスト、選択したモデル、ボイス ID を Aniwaffle に送信します。**Voice preview** に入力したセリフは拡張機能の設定には保存されません。

## うまく動かないときは

| 症状 | 確認すること |
| --- | --- |
| ボイスの一覧が空になる | **Enabled** にチェックが入っていることと、API キーが有効なことを確認し、**Reload** を押してください。 |
| HTTP 401 | Aniwaffle の API キーを確認し、**Reload** を押してください。 |
| HTTP 402 | クレジット残高と、読み上げるテキストの長さを確認してください。 |
| HTTP 403 | ワークスペースで使えるモデルやタグ、残りの体験回数を確認してください。**Waffle Mono Flash** もお試しください。 |

音声の生成に失敗しても、拡張機能が自動で再試行することはありません。

## 開発

Node.js 22.15 以降の 22 系、または 24 系で `node --test` を実行してください。テストにはサンプルデータを使うため、API キーは不要です。ローカルで変更を試す場合は、このリポジトリを上記の `third-party` ディレクトリに配置してください。

[SillyTavern の TTS プロバイダーの実装例](https://github.com/SillyTavern/Extension-TTSProviderExample)をもとに開発しました。[GNU AGPL v3](LICENSE) の下で配布しています。
