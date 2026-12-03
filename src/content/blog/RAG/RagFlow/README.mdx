---
title: "RAGFlow-RAG"
description: "RAGFlow-窥一斑而知全豹，从RAGFlow的结构深挖RAG中会那些需要注意的点"
pubDate: 2026-2-10
section: RAG
categories:
  - RAGFlow
---

## RagFlow简介

RagFlow 是一个开源 RAG 引擎。大概24年我就用过了，但是那时候年少无知，也不知道去深挖下，因此没有详细看，后来闲下来阅读了下源码，深感自己的无知， 其分为初版和现在的版本，之前提供不同类型的文档比如book,law,medicine等等，后来就纯按文档类型进行梳理了，我觉得也合理
其中囊括了布局，内容，特殊内容的分析和提取，下面我详细展开说下RAG的部分，按照提取文档提取顺序展开

## 文档的类型

这里我先说下RAGFlow之前的链路，即按照文本的种类进行抽取，比如法律文本有很多的条文，比如刑法xxx条，民法典第xxx条。而小说可能又有类似POV的写法。一个大章节是 POV: JohnSnow, 之类的。
以下是RAGFlow内置的指定类型解析器，等用到的时候再说，下面梳理RAGFlow的流程

rag/app/
├── __init__.py      # 空（仅 license header）
├── audio.py         # 音频文件 chunk
├── book.py          # 书籍 PDF chunk
├── email.py         # 邮件 .eml chunk（复用 naive.chunk）
├── laws.py          # 法律文书 chunk
├── manual.py        # 手册 chunk
├── naive.py         # 通用解析器（最大 57KB）— Docx/Pdf/Markdown/Txt/HTML/Epub/Json
├── one.py           # 单页 PDF chunk（图片+OCR 混合）
├── paper.py         # 论文 chunk
├── picture.py       # 图片 chunk（VLM vision）
├── presentation.py  # PPT/演示文稿 chunk
├── qa.py            # 问答对 chunk（Excel/Pdf/Docx）
├── resume.py        # 简历解析（最大 118KB，含大量结构化逻辑）
├── table.py         # 表格 chunk（Excel/CSV）
└── tag.py           # 标签 chunk（知识图谱标签提取）

### Flow — 整体管道

```
文档上传
  │
  ▼
┌─────────────────────────────────────────────────────┐
│                   Pipeline (Graph)                   │
│                 编排入口，串联各组件                     │
└─────────────────────────────────────────────────────┘
  │
  ▼
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│   File   │───▶│  Parser  │───▶│ Chunker  │───▶│Tokenizer │───▶│Extractor │───▶│Compiler  │
│ 文件读取  │    │ 文档解析  │    │ 文本分块  │    │  向量化   │    │ LLM 抽取  │    │ LLM 重组  │
└──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘
                                    │
                                    ├── TokenChunker    按 token 数切分
                                    └── TitleChunker    按标题层级切分
```

**组件目录：**

```
rag/flow/
├── base.py              # ProcessBase / ProcessParamBase
├── pipeline.py          # Pipeline(Graph) — 编排入口
├── file.py              # File — 文件读取
├── parser/              # Parser — 文档解析
├── chunker/             # Chunker — 分块策略
│   ├── token_chunker.py
│   └── title_chunker/
├── tokenizer/           # Tokenizer — 编码/向量化
├── extractor/           # Extractor — LLM 信息提取
└── compiler/            # Compiler — LLM 重分块/合并
```

### parser-文档解析器

#### pdf解析

我自己在设计的时候，参考了RAGFlow的设计，集成了普通的pdf parser和OCR两种方式，
前者作为通用的PdfReader方式去提取纯文字，适用于标准的pdf或者OCR不通的情况。
后者是一条整体的链路，除了preprocess（比如扫描件存在问题，但是这稍微小众一点），还需标定文本的read order以及文本类型（text,title,tale,image）等，然后结合内容信息最大程度保留文本的语义。形成markdown后，进行chunk

### PDF 解析链路

```
                            ┌──────────────────────┐
                            │   PDF 文件输入         │
                            └──────────┬───────────┘
                                       │
                                       ▼
                            ┌──────────────────────┐
                            │     PdfParser         │
                            │   判断文档可解析程度     │
                            └──────────┬───────────┘
                                       │
                 ┌─────────────────────┼─────────────────────┐
                 │                                           │
                 ▼                                           ▼
    ┌────────────────────┐                    ┌────────────────────┐
    │  结构化 PDF         │                    │  非结构化/扫描件     │
    │  (有文本层/标签)     │                    │  (纯图片/无结构)     │
    └────────┬───────────┘                    └────────┬───────────┘
             │                                         │
             ▼                                         ▼
    ┌────────────────────┐                    ┌────────────────────┐
    │   PdfReader 直接读  │                    │  预处理(可选)       │
    │  提取文字即可       │                    │  纠偏/去噪/增强      │
    └────────────────────┘                    └────────┬───────────┘
                                                       │
                                                       ▼
                                            ┌────────────────────┐
                                            │   Layout Detection  │
                                            │   + Classification  │
                                            │   (同步完成)         │
                                            │                     │
                                            │（文本排序位置信息     │
                                            │  title/text/table/  │
                                            │  image/...          │
                                            └────────┬───────────┘
                                                       │
                                                       ▼
                                            ┌────────────────────┐
                                            │   Read-Order 排序   │
                                            │   (基于坐标后处理)    │
                                            └────────┬───────────┘
                                                       │
                                                       ▼
                                            ┌────────────────────┐
                                            │   VLM 输出 Markdown  │
                                            │   含文本+图片+表格    │
                                            └────────┬───────────┘
                                                       │
                                                       ▼
                                            ┌────────────────────┐
                                            │   Chunk → Embedding │
                                            └────────────────────┘
```


#### docx、doc解析  

docx类文本的好处是，由于其本身是ooxmll类型，本身的段落，文本，表格都是对象类型可以直接拿到，前提是他们是标准文档, 如果不是的话会出现大量的一般文本，这样很难去搞定文本梳理，不过一般企业级文档，最好强制要求有层级，不可能为单独的杂乱文件构建边缘case,收益太小了

#### ppt,md,text,xlsx

以上文档倒是一般，其本身也不复杂，xlsx，txt这类都可以直接读取，倒是不复杂，ppt是我的话我直接就走OCR了，这没啥好说的

### chunk 文本的拆分方式

文本的拆分方案从23，24一路演化到今天，从不管文本语义的hard chunk，即 chunk_size和 overlap都设置为固定值的方式，
第二种则是层级的rag，包含段落语义上的聚类相似度后拆分，chunk相似度计算拆分 + 根据标题的划分（同一级的文字拆分为同一chunk等）

RAGFlow提供了2种方式，**GroupChunker**和**Hierarchy_Chunker**

#### GroupChunker
