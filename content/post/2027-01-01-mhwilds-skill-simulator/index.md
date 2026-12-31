---
title: "モンハンワイルズ用スキルシミュレーターを公開しました（ブラウザ完結・広告なし）"
date: 2027-01-01T08:40:00+09:00
draft: false
description: "モンスターハンターワイルズ用のスキルシミュレーターをブラウザ完結型（HiGHS WebAssembly）で作成・公開しました。武器/防具スキル分離、追加スキル検索、最低属性耐性、限界突破スロット、必要素材・解放条件の確認に対応。"
tags:
  - monster-hunter
  - ai-development
cover:
  image: "cover.png"
---

モンスターハンターワイルズ（MHWilds）用のスキルシミュレーターを作り、このサイト上でそのまま使えるように公開しました。登録やインストールは不要で、ブラウザ内（WebAssembly版の混合整数線形計画ソルバー HiGHS）で計算が完結します。

<div style="text-align:center; padding:24px 16px; margin:20px 0; background:#f5f6fa; border-radius:16px;">
  <a href="/mhwilds-sim/"
     style="display:inline-block; width:100%; max-width:360px; padding:16px 20px; background:#c27824; color:#fff; text-decoration:none; font-size:18px; font-weight:bold; border-radius:12px;">
    スキルシミュレーターを開く（無料）
  </a>
  <p style="margin:10px 0 0; font-size:14px; color:#555;">ブラウザ内完結（HiGHS WASM）・広告なし・検索条件やマイセットはブラウザに自動保存</p>
</div>

## 主な機能

* **武器スキルと防具スキルの分離**：ワイルズの仕様に合わせて、武器スロットに詰める武器スキルと、防具・シリーズ／グループスキルを分けて検索できます。生産武器プリセットからのスロット・固有スキル読込や、巨戟アーティアの武器シリーズ／グループ指定にも対応しています。
* **追加可能スキルの自動検索**：現在の条件を満たしたまま、さらに追加できる武器スキル・防具スキル・シリーズ／グループスキルを自動で洗い出します。候補をクリックするとそのまま条件に追加して再検索します。
* **最低属性耐性の指定（スキル込み）**：火・水・雷・氷・龍の最低耐性値を指定できます。防具の素耐性に加えて、属性耐性スキル（Lv1:+6 / Lv2:+12 / Lv3:+20）と装飾品を含めて条件を満たす構成を探します。
* **限界突破スロット対応**：レア5防具（全3枠+1）・レア6防具（左2枠+1、上限3）の限界突破強化スロットに切り替えて計算できます。
* **必要素材・解放条件の確認**：検索結果の防具名・護石名をクリックすると、必要素材・生産費用とあわせて、サイドミッション・もちもの交換・支援船・闘技大会・歴戦王γ・イベント等の解放条件を確認できます。
* **除外・固定・所持装飾品管理**：結果カードから防具・護石の固定や除外、未所持装飾品の1クリック除外ができます。手持ち護石や所持装飾品の個数登録、マイセット保存もブラウザ（`localStorage`）に保存されます。

## ソースコード・CLI版

Python製のCLI版・ローカルサーバー版も含め、GitHubで公開しています（GNU GPL v3）。

* リポジトリ：[america/mhwilds-sim](https://github.com/america/mhwilds-sim)

## データ出典・ライセンス

* 装備・スキル・装飾品・護石データ：[EXXXI/WildsSim](https://github.com/EXXXI/WildsSim)（MIT License）
* 防具・護石の必要素材データ：[LartTyler/mhdb-wilds-data](https://github.com/LartTyler/mhdb-wilds-data)（GNU GPL v3）
* ブラウザ内ソルバー：[highs-js](https://github.com/lovasoa/highs-js)（MIT License）
