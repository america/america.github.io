---
title: "電源を入れるとWindowsが起動する。起動順を直すサービスの設定が古くなっていた"
date: 2026-11-06T00:00:00+09:00
draft: false
description: "ArchとWindows 11を別々のSSDに入れたASRock A520M Pro4で、電源を入れるとGRUBが出ずにWindowsが起動することがある。起動順を直すsystemdサービス、BIOSイメージの解析、起動項目の番号のずれまでを辿った調査記録。確認できたことと、まだ分かっていないことを分けて書く。"
tags:
  - arch-linux
  - debugging
  - reverse-engineering
  - uefi
cover:
  image: "cover.png"
---

ArchとWindows 11を別々のSSDに入れて、GRUBで起動している。電源を入れると、GRUBのメニューが出ないままWindowsが起動することがある。毎回ではない。8月から続いていて、そのたびにBIOSに入ってBoot Option #1をGRUBに戻している。

11月6日にも起きたので、ここまでの調査を記録に残す。先に書いておくと、原因はまだ断定できていない。対処を1つ入れて、1回だけ効いたことを確認した段階だ。調査はClaude Codeと進めた。

## 環境と症状

- マザーボードはASRock A520M Pro4、BIOSはP3.90(AMI製、2025年9月30日付)
- ArchはNVMeのSSD、Windows 11は別のSATA SSD。ブートローダーはGRUB
- Windowsの`bootmgfw.efi`は、Windows側のSSDの4番目の区画(ESP)に入っている

症状はこうだ。電源を入れるとGRUBが出ずにWindowsが起動する。再起動してF2でBIOSに入ると、Boot Option #1がWindows Boot Managerになっている。GRUBに直して保存すればArchが起動する。ところが、電源を落として入れ直すと、また同じことが起きることがある。

困るのは夜中だ。NASから03:15ごろにWake-on-LANでこのPCを起こして、Archのバックアップを取っている。そのときWindowsが起動すると、バックアップは失敗する。NASのログとWindowsのイベントログを照合した11月5日の記録では、Windowsが起動して失敗した夜が8/7、10/5、10/10、11/2、11/5の5回ある。この照合は今回やり直していない。

2025年11月にも、同じASRock環境でデュアルブートの記事を書いた([ASRock環境のArch+Windowsデュアルブート問題の記録](/post/dualboot-issue-asrock/))。あのときは同じSSDにArchとWindowsを入れていて、ブートローダーはsystemd-bootだった。今は構成が違う。

## 起動順を直すサービス

8月に`fix-bootorder.service`を作った。Archが起動するときに、`efibootmgr`で起動順(`BootOrder`)をGRUB先頭に書き直すだけのoneshotサービスだ。

```text
[Service]
Type=oneshot
ExecStart=/usr/bin/efibootmgr -o 0001,0000,0004,0005
```

これは10月6日以降の内容だ。数字は`efibootmgr`が表示する起動項目の番号で、0001がGRUB、0000がsystemd-boot、0004がNVMeのESPにある汎用の項目(`UEFI OS`)になる。最後の0005は、10月までWindowsの番号だった。

このサービスには限界がある。Archが起動した後にしか動かない。電源を入れた時点でWindowsが選ばれたら、サービスの出番はない。

## 失敗した対処: bootmgfw.efiをGRUBに差し替える

8月9日に、Windows側の`bootmgfw.efi`をGRUBのファイルに差し替えて、BIOSがどの項目を選んでもGRUBが起動する形にしようとした。本物は`bootmgfw-original.efi`に改名して残し、GRUBのメニューに「Windows 11 (real bootmgfw)」を足した。

結果は`grub rescue`だった。差し替えたGRUBの`prefix`が`(,gpt1)/grub`という、起動したディスク自身の1番目の区画を指す相対指定で、Windows側のSSDから起動すると、そこに`/grub`がない。8月27日に、Windowsが起動しなくなったので本物に戻した。

## 書き換える直前の状態を残す

10月6日に、サービスへ`ExecStartPre`を足した。書き換える直前の`efibootmgr -v`を`/var/log/bootorder-before-fix.log`に追記する。Archが起動した時点でNVRAMがどうなっていたかが、起動のたびに残る。

```text
ExecStartPre=-/bin/sh -c '{ echo "=== $(date -Is) ==="; efibootmgr -v; echo; } >> /var/log/bootorder-before-fix.log 2>&1'
```

## 10/6の実験: Windowsを並びから外す、入れる

当時のWindowsの番号は0005だった。サービスは、この0005を`BootOrder`から外していた。外した状態で`poweroff`して電源を入れ、F2でBIOSを見ると、Boot Option #1がWindows Boot Managerに戻っていた。

並びの末尾に0005を足して、同じ手順を繰り返した。Boot Option #1はGRUBのままだった。その後の10/7の電源投入3回も、GRUBで起動した。10/7から10/19の間にArchが起動したときの記録12件は、どれもGRUBが先頭で、Windowsは並びの末尾に残っていた。

この時点の仮説は、BIOSが、`BootOrder`にないWindowsの項目を、電源投入のときに作り直して先頭に入れる、というものだった。

## BIOSのイメージを読む

仮説をBIOSの実物で確かめたくなった。ASRockの公式サイトからP3.90のイメージを落とし、`uefi-firmware-parser`で部品に分けて、起動項目を扱う部品(`Bds`)をGhidraでC言語に戻して読んだ。読んだ範囲で分かったことは4つある。

- BIOSは、`BootOrder`に載っている`Boot####`だけを読み込む。載っていない項目は、BIOS内部のリストに入らない
- BIOSは、OSごとのブートローダーのパスと表示名の対応表を持っている。`\EFI\Microsoft\Boot\bootmgfw.efi`は`Windows Boot Manager`、`\EFI\BOOT\BOOTX64.EFI`は`UEFI OS`になる。ディスクにそのファイルがあって、同じ項目がリストになければ、BIOSが新しい項目を作る
- BIOSが作った項目は、`OptionalData`の先頭に`00 00 42 4f`という印が付く。実機の`Boot0004`(`UEFI OS`)と`Boot0005`(`Windows Boot Manager`)に、同じ印が付いていた
- 新しい項目を先頭に入れるか末尾に入れるかは、`NewOptionPolicy`という変数で決まる。読めなければ先頭に入れる

この読み方が正しければ、サービスがWindowsを`BootOrder`から外すたびに、BIOSがWindowsを作り直して先頭に入れることになる。10/6の実験の結果とは合う。ただし、読んだだけで、BIOSを動かして確かめてはいない。このPCの`efivars`に`NewOptionPolicy`は見当たらなかったが、OSから見えない形で存在するのかどうかは分からない。ArchのGRUBとsystemd-bootは対応表になく、BIOSは作らない。

## 10/21の番号ずれ

ログに残った`efibootmgr -v`でWindowsの番号を追うと、10月21日の16:56までは0005で、19:26の記録では0006になっていた。16:56の時点で0006と0007だったのは、挿していたUSBメモリの項目だ。19:26には、0005が別のSSDの3番目の区画を指す`UEFI OS`に変わっていた。番号が変わった理由は分からない。同じ日に別のSSDのGRUBの起動項目を足す作業をしていたが、そのコマンドの記録(19:51)は、番号が変わった後だ。

サービスの並びは`0001,0000,0004,0005`のままだった。0005がWindowsだった間は正しかったが、10月21日からは、Windowsではない項目を指している。Windows(0006)は、サービスが動くたびに並びから外れていたことになる。

Windowsの番号が変わったのは、今回が初めてではない。8月の調査ではWindowsは0006、10月5日には0005になっていて、サービスは存在しない0006を指定して、約6週間、気づかないまま失敗し続けた。番号を決め打ちする作りが悪い。

## 11月6日の記録

00:47に`poweroff`して電源を入れたら、GRUBのメニューが出ずにWindowsが起動した。BIOSでBoot Option #1をGRUBにして保存すると、00:50にArchが起動した。サービスは00:50:30に、Windowsを並びから外している。

01:08:05に`sudo poweroff`した。電源を入れてF11の起動メニューを出し、GRUBを選んでArchを起動した。サービスが動く直前の`BootOrder`は`0006,0001,0000,0004,0005`、Windowsが先頭だった(ログの01:08:59)。

この間に`BootOrder`を書き換えたのは誰か。分かる範囲はこうだ。

- 00:50:30から01:08:05まで、Archは動き続けていた。journalに出る起動順の操作は、サービスの実行と`poweroff`だけ
- 電源を切る瞬間の起動順は、`bootorder-watch`という自作ツールの記録で分かる。10分おきと、シャットダウンのときに1回、`efibootmgr`の出力を保存して、前回との違いを記録するツールだ。01:08:07のシャットダウン時の記録と、次の起動の01:09:54の記録の間に、起動順の変更は記録されていない。つまり電源を切る時点の起動順は、サービスが書いた`0001,0000,0004,0005`と同じだった
- 電源を切ってから次のArchが起動するまでは、39秒だった。その間にWindowsは動いていない

電源を切ってから入れ直す間に、起動順をWindows先頭に変えたのはBIOSだと考えている。

## 対処

01:15に、サービスの`ExecStart`へWindowsの0006を足した。

```text
ExecStart=/usr/bin/efibootmgr -o 0001,0000,0004,0005,0006
```

01:16:03に`poweroff`して、01:16:43に電源を入れた。GRUBが起動した。サービスが動く直前の記録(01:16:55)は`0001,0000,0004,0005,0006`で、BIOSによる変更は残っていなかった。電源を切ってから入れ直すまでの時間は、01:08の回と同じ約40秒だ。01:08の回はWindowsが先頭になっていた。

## まだ分かっていないこと

- 確認できたのは1回だけ。10/6の実験も、確認は各1回だった。今夜以降のバックアップの結果で見る
- Windowsを並びに入れておけば防げる、とはまだ言えない。10/10の夜は、並びの末尾にWindowsが入っていた設定(10/6の対処のあと)で、Windowsが起動した記録がある。そのときの起動順は残っていない
- BIOSがWindowsを先頭に入れる条件は分かっていない。電源を切る時間の長さか、直前の電源の切り方か、別の何かかは、記録からは決められない
- 10/5 03:30の、最初のWindows起動のきっかけ。10月7日の調査から進んでいない
- `NewOptionPolicy`の実際の値

## 振り返り

今日、Claude Codeに調べ直してもらったところ、最初の答えは「原因は特定できていない」だった。実際は、10月6日と7日に自分で書いたノートに、BIOSの動きの仮説と、実験の結果と、BIOSイメージの読み取りまで残してあった。ノートを読ませてから、話が進んだ。

番号を決め打ちするサービスは、番号が変わると、何も言わずに効かなくなる。`bootorder-watch`は、通知する条件が「先頭がGRUBでなくなったとき」だけで、Windowsが並びから外れていても通知しない。起動項目を名前で並べる版に作り直すかは、バックアップの結果を見てから決める。
