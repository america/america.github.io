---
title: "自作の日本語キーボード「Kanade」をスマホに入れる方法"
date: 2026-12-06T00:00:00+09:00
draft: false
description: "自作したスマホ用の日本語フリックキーボード「Kanade」のダウンロードと、つかいはじめるための4ステップ手順です。無料・広告なし・ネット通信なし。"
tags:
  - kanade
  - 個人開発
  - 日本語入力
cover:
  image: "cover.png"
---

スマホ用の日本語フリックキーボード **Kanade（カナデ）** を作りました。お金はかからず、広告もネット通信もありません。

<div style="text-align:center; padding:24px 16px; margin:20px 0; background:#f5f6fa; border-radius:16px;">
  <img src="icon.png" alt="Kanade" style="width:88px; height:88px; border-radius:20px; display:block; margin:0 auto 14px;">
  <a href="https://github.com/america/Kanade/releases/download/v0.1.4/kanade-v0.1.4-arm64-v8a.apk"
     style="display:inline-block; width:100%; max-width:360px; padding:16px 20px; background:#282A77; color:#fff; text-decoration:none; font-size:19px; font-weight:bold; border-radius:12px;">
    ここを押してアプリを入れる（無料）
  </a>
  <p style="margin:10px 0 0; font-size:14px; color:#555;">お金はかかりません・広告もありません・打った文字が外に送られることはありません（v0.1.4 / 11種類のスキン対応）</p>
</div>

## つかいはじめる手順

1. **上の青いボタンを押す**
   「ダウンロードしますか？」と出たら「はい（ダウンロード）」を押します。
2. **終わった通知を押して「インストール」を押す**
   もし「許可」の画面が出たら、スイッチを右にして「戻る」を押してください。
3. **スマホの「設定（歯車のマーク）」を開く**
   「システム」→「キーボード」→「画面キーボード」を開いて、**Kanade** のスイッチをオンにします。
4. **文字を打つ画面でキーボードを切り替える**
   画面の右下に出る「キーボードの絵」か「地球の絵」を押して、**Kanade** を選べば使えます。

合わなければ、普通のアプリと同じようにいつでも消せます。

---

## iPhone で使いたい場合（AltStore / SideStore 向け）

iPhone は Apple の仕様で、ボタン1つでの直接インストールができません（App Store 公開には毎年 15,000 円ほどの費用がかかるため、現在は未公開です）。

### iPhone だけで入れられますか

今の Kanade は、iPhone だけでは入れられません。最初の1回は、パソコン（Windows または Mac）が必要です。

配布している iPhone 用ファイル（約 25 MB の `.ipa`）には、署名がついていません。iPhone に入れるには、自分の Apple ID で署名する必要があります。その作業を、パソコンで動くツールが行います。

* [iPhone 用ファイル（v0.1.4-ios）をダウンロード](https://github.com/america/Kanade/releases/tag/v0.1.4-ios)（iOS 16 以上）

### ツールごとの違い

| ツール | パソコンが必要な場面 |
|---|---|
| AltStore | 入れるとき。7日ごとの更新も、AltServer を動かしているパソコンと同じ Wi-Fi につなぐ必要があります |
| SideStore | 最初の1回だけ（SideStore 本体の導入と、ペアリングファイルの作成）。そのあとの更新は iPhone だけでできます |
| Sideloadly | 入れるとき（パソコンから署名して iPhone へ転送します） |

パソコンを使うのが最初の1回で済むのは SideStore です。手順は公式の資料にあります。

* [SideStore の導入手順（公式）](https://wiki.sidestore.io/guides/install)
* [AltStore の導入手順（公式）](https://faq.altstore.io/altstore-classic/your-altstore)

### 無料の Apple ID で入れるときの制限

* 署名は7日で切れます。切れるとキーボードが使えなくなるので、7日ごとに更新が必要です。
* 同時に入れられるアプリは3つまでです。
* アプリごとの登録番号（App ID）は、7日間に10個までです。キーボードのような拡張機能も、1つにつき1個数えます。
* 有料の Apple Developer アカウントなら、署名は最長1年もちます。

### パソコンなしで入れる方法

日本でも、iOS 26.2 以降の iPhone では、App Store 以外のアプリストアが使えます。その1つの AltStore PAL を使えば、パソコンなしでアプリを入れられます。ただし、ストアにアプリを載せるには、作る側が Apple に登録して審査を受ける必要があります。Kanade は今のところ対応していません。

### 入れたあとの設定

iPhone の「設定」→「一般」→「キーボード」→「キーボード」→「新しいキーボードを追加」から **Kanade** を追加してください。

---

## Windows 11 で使いたい場合（試験版）

Windows 11（64-bit）向けの TSF IME 試験版も公開しています。

* [Windows 11 用 ZIP（v0.1.4-windows）をダウンロード](https://github.com/america/Kanade/releases/tag/v0.1.4-windows)
* 展開して `install.bat` を右クリック →「管理者として実行」後、`Win + Space` で **Kanade** に切り替えられます（かな切替は `Ctrl + Space` / `Alt + \`` / `半角/全角`）。
