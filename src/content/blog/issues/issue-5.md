---
title: "两个 Agent，一份 plan.txt"
description: "Agent FS 与 Sandbox 的十二章实验路线。从 Linux、Just Bash 和 Mirage 里的同一条命令出发，追踪文件如何共享、代码在哪里执行、沙箱销毁后哪些改动还在。"
section: "agent-fs-sandbox"
categories: ["AgentFS","Sandbox","Linux","分布式文件系统"]
author: "juju"
pubDate: "2026-12-27T12:12:56.958Z"
issueSource: "https://github.com/leeejuju/blog/issues/5"
issueContentHash: "01b38b13539db77b3ffbe83405aa1b44eec5f4faa06936b2e8befeee283b89e8"
---

给两个 Agent 一份项目，让 A 改计划，B 读计划。它们都在 `/workspace` 里，都说自己打开了 `plan.txt`。A 在文件末尾写了一个 `+A`，然后删掉了文件。等 A 退出，B 再打开原来的路径，会读到什么？

光看这两行命令，答不出来。

```sh
# A 在自己的工作区执行
printf '+A' >> /workspace/plan.txt
# B 在自己的工作区执行
cat /workspace/plan.txt
```

先只做追加，**让 B 读一次，再让 A 删除，B 重新打开读第二次**。如果两个工作区挂了同一份可写目录，B 先读到改动，再发现文件没了。如果它们共用一份只读原稿、各有一层可写空间，B 两次读到的都是原稿。

这就是我把文件系统和沙箱放在一起讲的原因。每次看到 Agent 调用终端，我都想把三个问题答全。**谁在执行这条命令？它能看到哪份数据？执行环境消失后，改动还在哪里？**

## 第一篇　两个工作区里的同一个名字

### 第 1 章　同一路径，为什么有两种结果？

从最容易误解的 `cd` 开始。把工作目录设成 `workspace`，在权限允许的情况下，程序依然能用 `../outside.txt` 读到上一级。工作目录只决定相对路径从哪里开始查找。

再跟着一次 `open` 走。内核沿着当前进程看见的挂载树逐段找名字。学到这里，能把 [VFS](https://docs.kernel.org/filesystems/vfs.html) 里的目录项（dentry）、文件对象的身份（inode）和文件系统实例（superblock）串起来，就够做下面这组实验了。

| A 和 B 的挂载方式 | A 追加后，B 重新打开 | A 删除后，B 重新打开 |
| --- | --- | --- |
| 各自的挂载命名空间，共用一个可写目录 | 原稿+A | 文件不存在 |
| 同一只读下层，各有独立的 OverlayFS 上层 | 原稿 | 原稿 |

**过关题**　为什么两个进程即使有不同的挂载命名空间，也可能一起改掉原稿？在第二组实验中，找出 A 追加时复制到上层的文件，再找出删除后遮住下层同名文件的标记。能用 [copy-up 和 whiteout](https://docs.kernel.org/filesystems/overlayfs.html) 解释表里四个结果，就可以收章。

### 第 2 章　B 一直开着文件，会看到新内容吗？

第一章故意让 B 每次都重新打开。现在只改一个条件，B 一直拿着上次打开的文件描述符。让 A 先原地改写，再把另一个文件改名替换到原路径。

这个小实验只需要 Python 和一个临时目录。先猜三次打印分别输出什么。

```python
from pathlib import Path
from tempfile import TemporaryDirectory

with TemporaryDirectory() as directory:
    plan = Path(directory) / "plan.txt"
    plan.write_text("原稿", encoding="utf-8")
    with plan.open(encoding="utf-8") as reader:
        plan.write_text("第一版", encoding="utf-8")
        print(reader.read())
        replacement = plan.with_name("next.txt")
        replacement.write_text("第二版", encoding="utf-8")
        replacement.replace(plan)
        reader.seek(0)
        print(reader.read())
        print(plan.read_text(encoding="utf-8"))
```

在普通 Linux 本地文件系统上，结果依次是「第一版」「第一版」「第二版」。[替换路径](https://man7.org/linux/man-pages/man2/rename.2.html)之后，旧描述符依然引用先前打开的对象。

再把一个只读目录交给用户态程序提供。借助 [FUSE](https://docs.kernel.org/filesystems/fuse/fuse.html)，普通的 Linux 程序仍能按路径打开文件，内核会把需要后端处理的请求交给用户态文件系统。观察两次读取产生的请求数量，记下缓存可能省掉了哪些请求。

**过关题**　把实验迁到 [JuiceFS](https://juicefs.com/docs/community/guide/cache/) 的两个客户端。分别记下 A 写入、关闭，B 用旧句柄读、重新打开读的时刻。解释结果时，把文件身份变化和缓存可见性分开。只用本机的读者先画出预期时序，把远程结果留到第 10 章验证。

### 第 3 章　两个 Agent 都保存成功，为什么少了一行？

A 和 B 都读到「原稿」。A 加上「跑测试」，B 加上「写文档」。两边都用临时文件加原子替换保存。每次保存都完整，最后却可能只剩一个人的修改。

先用同一把锁保护完整的读、改、写过程，再试一次带版本条件的提交。接着看 [CephFS 的 MDS 和客户端能力](https://docs.ceph.com/en/latest/cephfs/capabilities/)怎样协调客户端缓存。把对文件的协调和对两份计划内容的合并分开考虑。

**过关题**　画出两次读取和两次保存的先后顺序。让第二次保存能检测出旧版本，给出一次同时保留两行的结果。

## 第二篇　一条命令究竟在哪里运行

### 第 4 章　Just Bash 和 Mirage 里的 cat 在读什么？

给三个环境准备同名的 `/workspace/plan.txt`，内容分别写成「本机」「内存」「远端样本」。每次只执行 `cat /workspace/plan.txt`，记录读到哪一份。远端样本先用模拟数据，不需要接入私人账号。

| 环境 | 谁解释命令 | 文件从哪里来 |
| --- | --- | --- |
| Linux 终端 | Shell 解析命令，系统运行 cat | 进程可见的挂载树 |
| [Just Bash](https://github.com/vercel-labs/just-bash) | TypeScript 实现的 Bash 解释器和内置命令 | 这次实验配置的内存文件系统 |
| [Mirage](https://docs.mirage.strukto.ai/home/introduction) | 虚拟终端处理命令，程序的执行位置取决于配置 | 工作区挂入的后端，可以是内存、对象存储或外部服务 |

继续问一个有用的问题。如果 Agent 看见的文件来自外部服务，把它从工作区删掉会怎样？先读挂载模式和后端对删除操作的定义，再在只读样本上验证拒绝路径。**路径长得像本地文件，并不能说明它支持哪些操作。**

**过关题**　给 Just Bash 和 Mirage 各画一张读请求流程图。把命令解释、路径解析、权限判断、后端取数标出来，再指出哪一步可能访问网络。

### 第 5 章　换成真正的程序，谁来限制它？

把 `cat` 换成项目自带的测试程序。它需要读取仓库、写临时文件，也许还会启动子进程。先写一份最小权限表，再把只读挂载、命名空间、Linux capabilities、seccomp 和 [cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) 逐项对应到具体限制上。

如果测试还需要访问包仓库，再对照[沙箱出口的凭据注入](https://vercel.com/docs/sandbox/concepts/credentials)。让代理为匹配的请求附加凭据，同时限制目标和操作范围。程序看不到密钥原文时，仍可能有权发起请求。

**过关题**　用无敏感信息的测试服务，分别验证只读源码、可写临时目录、资源上限和受限网络。指出哪项限制可以阻止写回文件，哪项可以阻止对外请求。

### 第 6 章　一个 Wasm 工具需要多大的运行环境？

先让一个 [Wasm 工具通过 WASI](https://docs.wasmtime.dev/api/wasmtime_wasi/struct.WasiCtxBuilder.html#method.preopened_dir) 访问工作目录。分别不给目录、只给读取权限、再给写入权限。保持程序不变，观察宿主交给它的目录句柄怎样影响结果。

接下来把需求换成运行现有 Linux 工具链。比较普通容器、[gVisor](https://gvisor.dev/docs/architecture_guide/intro/) 和基于 KVM 的 [Firecracker 微虚拟机](https://firecracker-microvm.github.io/)，追踪一次文件访问最终由哪一层内核处理。

**过关题**　为“只读检索一批文档”和“编译一份陌生仓库”分别选择执行环境，说清程序兼容性、可信边界和启动开销的取舍。

## 第三篇　沙箱停了，下一次从哪里开始

### 第 7 章　Unkernel 如何把 Linux 装进浏览器？

第六章把一个工具编译成 Wasm。[Unkernel](https://github.com/pithings/unkernel) 换了一个对象，把 Linux 内核编译成 Wasm，用户程序通过 kwemu 运行。进到这个 Linux 环境里，第一章的 OverlayFS 又出现了。只读发行版镜像在下层，用户改动放在上层。

**过关题**　在没有持久数据盘和接入持久数据盘的两种配置里，分别写入 `plan.txt`，彻底结束实例，再用相同配置启动。画出两条写入路径，标出哪一步决定下一次能否找回改动。

### 第 8 章　从同一时刻分出两个 Agent

把任务停在一个容易辨认的时刻。文件里写着「第一版」，进程内有一个计数器，外部测试服务也收到了一条记录。现在分别保存目录、文件系统和运行中的内存状态。参考 [Modal 的三类沙箱快照](https://modal.com/docs/guide/sandbox-snapshots)，为每种恢复方式列一张预期表。

再从同一个基线启动 A 和 B，分别改写计划。恢复前先确定外部挂载是否包含在快照中，恢复后检查两个分支有没有共用同一个远端对象。

**过关题**　证明 A 的回滚有没有影响 B。解释为什么恢复到请求发出前的内存状态，外部服务里仍有记录，以及重试时怎么避免重复提交。

### 第 9 章　AgentFS 怎样把工作区交给下一个执行者？

回到第二章的 FUSE。让已有工具照常用目录读写工作区，再从文件系统后端观察同一次操作。对照 [Turso AgentFS](https://github.com/tursodatabase/agentfs) 对文件、键值状态和工具调用的记录，与 [LayerFS](https://layerfs.ai/docs/introduction/) 的工作区、分支和提交。

这一章再回访 Mirage。让一个任务同时读一份虚拟目录里的远端资料，写一份受版本管理的本地计划。保存计划时，把引用资料的版本或内容摘要一起记下来。

**过关题**　销毁执行环境，交给另一个 Agent 恢复。它需要区分上次写出的文件、读过的外部资料和已经执行过的操作。指出仅靠目录快照缺少哪份证据。

## 第四篇　从单机实验走到多机协作

### 第 10 章　JuiceFS、CephFS 和 3FS 各适合回答什么问题？

把第二章的读者和第三章的写者分到两台机器。先对同一份计划做读写，再换成扫描大量小文件，最后让多个任务并行读取大块数据。每一轮只换一个条件。

| 研究对象 | 追踪的路径 | 要记录的证据 |
| --- | --- | --- |
| [JuiceFS](https://juicefs.com/docs/community/guide/cache/) | 写者关闭文件，另一客户端重新打开 | 缓存配置、读到的版本、可见时间 |
| [CephFS](https://docs.ceph.com/en/latest/cephfs/) | 多客户端查目录、修改同一文件，MDS 协调元数据 | 文件数量、并发度、目录操作延迟、冲突结果 |
| [DeepSeek 3FS](https://github.com/deepseek-ai/3FS) | 并行读取数据，对照 FUSE 和 [USRBIO](https://github.com/deepseek-ai/3FS/blob/main/src/lib/api/UsrbIo.md) 的请求路径 | 块大小、队列深度、吞吐和尾延迟 |

**过关题**　解释为什么一组出色的大块读取数据，不能直接预测 Agent 遍历源码树的速度。没有多机集群时，先根据公开设计画请求路径，把未实测的指标留空。

### 第 11 章　一百个沙箱怎样启动，谁能发布改动？

一个任务需要一百个候选解。可以预先准备空环境，等请求来了再分配。也可以先完成共同的初始化，从那个时刻派生多个执行环境。比较 [Kubernetes Agent Sandbox 的预热池](https://github.com/kubernetes-sigs/agent-sandbox) 和[跨节点派生微虚拟机的研究](https://arxiv.org/abs/2612.14394)，分别估算省下的启动时间、需要搬运的状态和每个分支的新增存储。

先用两个候选解验证发布流程。A 改计划的日期，B 改负责人，合并后两项都应保留。让两边再改同一个日期，这次必须把冲突交给审查者。

**过关题**　画清哪些状态能预热、哪些要为每个任务重新分配。把“生成候选结果”和“有权写回共享分支”交给不同角色，验证未选中的候选不会改动正式版本。

### 第 12 章　做一个能交接的多 Agent 工作台

把第一章那个问题再做一遍。这次让 A 和 B 在不同环境里工作，给它们同一份基线、各自的写入层和一份只读资料。中途终止 A，换一个实例接手，最后只发布一个审查过的版本。

1. **读资料**　用 Just Bash 检索内存样本，再用 Mirage 读取挂入的同一份资料，比较命令输出和后端请求。
2. **改计划**　分别在本机 Linux、Wasm 工具和 Unkernel 环境里更新相同内容，记录各自拿到的目录权限。
3. **交接与恢复**　从保存的工作区接续任务，检查文件、进程状态和外部记录。故意重试一次，检查测试服务是否重复记账。
4. **审查与发布**　合并兼容改动，保留冲突证据，发布后撤回一次，验证 B 的独立工作区没有被覆盖。

**最终交付**　留下一张执行与存储架构图、一份可重复的实验记录、一份恢复后的差异清单。回到开头，假如有人说“我在沙箱里删了 `plan.txt`”，你现在能先问清它挂的是什么、谁有写权限、删除发生在哪一层，再判断另一位 Agent 能否找回原稿。
