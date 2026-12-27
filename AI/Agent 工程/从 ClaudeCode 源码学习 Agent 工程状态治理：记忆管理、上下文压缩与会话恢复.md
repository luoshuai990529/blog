---
title: 从 ClaudeCode 源码学习 Agent 工程状态治理：记忆管理、上下文压缩与会话恢复
tags:
  - AI
  - Agent
  - Agent工程
  - 状态治理
  - 记忆管理
  - 上下文压缩
  - 上下文工程
  - 会话恢复
aliases:
  - Agent 状态治理
  - Agent 记忆管理
  - Agent 上下文压缩
  - Agent 上下文工程
  - Agent 会话恢复
---

# 从 ClaudeCode 源码学习 Agent 工程状态治理：记忆管理、上下文压缩与会话恢复

## 一、背景：为什么从 ClaudeCode 源码看 Agent 状态治理

一个任务做到一半，终端关了。重新打开会话，Agent 还能记得上次改了哪些文件、在哪个工作树里执行命令、哪些测试已经通过吗？

这是我读本地 `ClaudeCode` 源码时关注的问题。和普通聊天机器人相比，ClaudeCode 这类 AI Coding Agent 要在真实工程环境里持续工作。对话能接上，任务却未必能接着做。下面是我从源码中整理的一些工程实践。

以一次复杂任务为例，Agent 一边执行，一边读取和更新这些信息。

- 用户需求和补充约束。
- 项目规则、CLAUDE.md、技能（Skills）、钩子（Hooks）。
- 文件读取结果。
- 命令行（Shell）输出。
- 搜索结果。
- 工具调用参数和返回值。
- 子 Agent 的探索结论。
- 待办事项（Todo）、计划（Plan）、验证状态。
- 文件修改历史。
- 当前工作目录和工作树状态（worktree）。

一次文件读取或一段测试日志，就可能让上下文比普通聊天增长得快得多。如果所有信息都只存在上下文窗口里，很快会遇到三个问题。

1. **上下文放不下。**
2. **关键信息被噪音稀释。**
3. **进程退出后无法恢复工作现场。**

要让 Agent 长时间运行，需要把这三件事分开处理。

```text
记忆管理
  → 把稳定信息和阶段性任务状态沉淀到上下文窗口之外

上下文压缩
  → 在上下文接近上限前，把历史压缩成可继续执行的最小上下文

会话恢复
  → 在重启、会话恢复（resume）、任务中断后，恢复可继续执行的工作现场
```

> [!summary] 核心判断
> 长期信息、当前任务进度、工具结果和完整的会话记录，各有各的保存方式。把这些状态放到上下文窗口之外，才能按需压缩历史，在进程重启后恢复任务。模型只需看到这一轮工作用得上的内容。

## 二、Agent 工程记忆管理最佳实践

### 1. 问题背景

用户偏好的沟通方式，下次会话可能还用得上。刚刚跑完哪些测试，通常只跟手里的任务有关。两类信息都要记，但不必在每一轮推理时把用户偏好、项目约定、历史反馈和任务摘要全部读一遍。

如果把这些内容都写进常驻 Prompt，会遇到下面几个问题。

- 常驻上下文越来越长。
- 提示词缓存命中率下降（Prompt Cache）。
- 旧信息和新信息混在一起，难以更新。
- 错误记忆难以删除。
- 每次调用都为不一定用到的信息付费。

ClaudeCode 把这两种用途分开，分别用长期记忆和会话记忆来处理。

### 2. ClaudeCode 源码体现

长期记忆主要在：

```text
src/memdir/
```

关键入口是：

```text
src/memdir/memdir.ts
src/memdir/paths.ts
```

其中 `loadMemoryPrompt()` 负责把记忆规则（memory）注入系统提示词，`isAutoMemoryEnabled()` 负责判断是否启用自动记忆。

这套长期记忆的核心设计是：

```text
记忆目录（memory/）
  → MEMORY.md 作为索引
  → 每条记忆单独写入一个 Markdown 文件（memory file）
  → 通过元数据头（frontmatter）描述名称、说明、类型等信息
```

查找记忆时，先看 `MEMORY.md` 这份简短的索引。具体内容分散在各自的文件里，可以按需读取。

会话记忆主要在：

```text
src/services/SessionMemory/
```

关键文件包括：

```text
src/services/SessionMemory/sessionMemory.ts
src/services/SessionMemory/sessionMemoryUtils.ts
src/services/SessionMemory/prompts.ts
```

主会话输出后，采样后钩子（post-sampling hook）会触发会话记忆模块（SessionMemory）的后台抽取逻辑。它会启动一个与主会话隔离的分叉 Agent（forked agent），把当前任务的关键进展写入会话记忆文件（session memory）。主 Agent 不必停下来自己写总结。

### 3. 抽象出来的最佳实践

Agent 记忆应该至少分成两层：

| 记忆类型 | 保存内容 | 更新方式 | 作用 |
|---|---|---|---|
| 长期记忆 | 用户偏好、项目约定、长期反馈、稳定知识 | 按主题写入独立文件 | 跨会话复用 |
| 会话记忆 | 当前任务进展、关键决策、未完成事项、验证状态 | 后台定期抽取 | 支撑长任务压缩和恢复 |

长期记忆适合保存稳定信息，例如：

- 用户偏好的沟通方式。
- 项目约定。
- 常用命令。
- 工程边界。
- 历史反馈。

会话记忆适合保存当前任务状态，例如：

- 当前任务目标。
- 已完成步骤。
- 关键决策。
- 已验证和未验证的内容。
- 风险点。
- 下一步计划。

这两类信息混在一个文件里，很快就会出问题。每次都把任务摘要写进长期记忆文件（memory），它就成了任务日志。下次开始新任务时，Agent 又会读到上一次的临时进度。

### 4. 为什么这样设计

把所有内容写进一个大的记忆文件（memory file），起初很省事，维护久了就能看出代价。

- 内容会越来越长。
- 模型不知道哪些记忆更重要。
- 删除过期信息困难。
- 重复记忆越来越多。
- 每次加载都会带来 token 成本。

用一份索引指向多个独立文件，维护起来就容易得多。

- 可按主题组织。
- 可局部更新。
- 可删除过期记忆。
- 可做检索和按需加载。
- 可审计记忆来源。

会话记忆更新得更频繁。如果总让主 Agent 停下手里的任务，回头总结刚才做了什么，连整理记忆的过程也会进入主会话。把更新会话记忆文件（session memory）的工作交给后台分叉 Agent（forked agent），就能让主 Agent 专心执行任务，也避免把整理时的上下文带回来。

### 5. 记忆管理落地建议

MVP 阶段先用一份索引，加上用户偏好和项目规则两个文件，就能开始。

```text
记忆目录（memory/）
  MEMORY.md
  user_preferences.md
  project_rules.md
```

然后逐步增加：

1. 给每条记忆增加元数据头（frontmatter）。
2. 区分用户记忆、项目记忆、反馈记忆、参考记忆。
3. 增加去重和更新规则。
4. 增加会话记忆文件（session memory）。
5. 在长任务中由后台任务定期抽取会话记忆（session memory）。
6. 在压缩时优先使用会话记忆（session memory），而不是临时总结全部历史。

决定一条信息要不要写进长期记忆时，先看能否从源码、数据库或文档中实时查到。能随时查到的，尽量不要再存一份。需要跨上下文复用，又不容易从当前环境推导出来的，才值得记下来。

## 三、Agent 工程上下文压缩最佳实践

### 1. 问题背景

想腾出更多上下文空间，先看看工具返回了什么。对 AI Coding Agent 来说，下面这些内容往往比用户说的话占用更多空间。

- 大文件读取结果。
- grep / glob 返回。
- shell 日志。
- 测试输出。
- WebFetch 内容。
- 子 Agent 回传内容。
- 多轮工具调用记录。

排查测试为什么失败时，一段日志很有用。问题查清后，接下来的每一轮就未必都要读完整日志了。一直保留这些输出，会带来几类问题。

- token 成本持续上升。
- 上下文窗口溢出。
- 模型注意力被旧工具结果占用。
- 当前任务目标被稀释。
- 提示词缓存被动态内容频繁破坏（Prompt Cache）。

### 2. ClaudeCode 源码体现

上下文压缩的主要入口在：

```text
src/query.ts
src/services/compact/
```

关键文件包括：

```text
src/services/compact/microCompact.ts
src/services/compact/autoCompact.ts
src/services/compact/compact.ts
src/services/compact/sessionMemoryCompact.ts
```

ClaudeCode 在每次模型调用前，会先处理当前消息列表（messages），大致顺序是：

```text
消息列表（messages）
  → 取压缩边界（compact boundary）之后的消息
  → 工具结果预算控制
  → 历史裁剪（snip / history trimming）
  → 轻量压缩（microcompact）
  → 上下文折叠后的投影视图（context collapse）
  → 自动压缩（autoCompact）
  → 调用模型
```

沿着这条调用链，可以看到 ClaudeCode 在不同阶段处理的是不同内容。

### 3. 多层压缩策略

#### 3.1 工具结果预算控制

先给单条消息里的工具结果设定大小上限，避免一次调用就占去大半个窗口。已经过时或超出预算的结果，可以替换、截断，也可以写到文件里。

#### 3.2 轻量压缩（microcompact）：清理工具结果

`microcompactMessages()` 主要清理旧的文件读取结果、shell 输出和搜索结果。它只处理不再需要的工具输出，无须重新理解整段任务历史、概括对话含义，所以适合频繁执行。

#### 3.3 自动压缩（autoCompact）：接近阈值前自动压缩

`autoCompactIfNeeded()` 根据当前 token 数判断离上下文上限还有多远，在达到上限之前就触发压缩，留出缓冲空间（buffer）。

为什么要提前？压缩本身也要调用模型，生成摘要还需要输出空间。等窗口完全用尽，连压缩请求都可能发不出去。

#### 3.4 会话记忆压缩（session memory compact）：优先使用持续维护的摘要

`trySessionMemoryCompaction()` 会先尝试用已有的会话记忆文件（session memory）来压缩历史。能不能用这份记忆，取决于以下几项检查。

- 会话记忆文件是否存在。
- 文件里是否还只有一份空模板。
- 哪些消息已经被总结过。
- 最近一段消息是否需要保留。
- 是否会切断 tool_use / tool_result 配对。
- 压缩后是否仍然超过阈值。

会话记忆文件（session memory）在任务执行过程中就会持续更新。直接复用这份记录，比等到窗口快满时再临时总结全部历史更稳定。

#### 3.5 传统压缩摘要（traditional compact summary）：摘要兜底

如果会话记忆压缩（session memory compact）不可用，ClaudeCode 就调用 `compactConversation()`，让模型生成会话摘要（conversation summary）来替换旧历史。

只有摘要，模型或许知道上一步做了什么，却不知道手边还能用哪些工具。ClaudeCode 还会把继续执行需要的资料和状态补回来。

- 近期文件附件。
- 当前 plan。
- plan mode 状态。
- invoked skills。
- deferred tools。
- agent listing。
- MCP 指令（MCP instructions）。
- session start hooks 结果。

压缩做得好不好，最终要看 Agent 能不能从上一次停下的地方继续做。

### 4. 抽象出来的最佳实践

Agent 上下文压缩应该分层做：

```text
第一层：工具结果清理
  → 控制文件读取、shell、搜索等大结果

第二层：轻量压缩
  → 清理旧工具输出，减少噪音和 token

第三层：会话级压缩
  → 用会话记忆（session memory）或摘要替代旧历史

第四层：压缩后重建
  → 重新注入继续执行所需的文件、计划、工具、技能（skills）、MCP、钩子（hooks）
```

压缩时需要保留的信息包括：

- 当前任务目标。
- 用户明确约束。
- 已完成步骤。
- 当前计划。
- 关键决策。
- 文件修改状态。
- 验证结果。
- 未完成事项。
- 风险和回滚信息。
- 最近仍然相关的原始消息。


### 5. 为什么这样设计

普通聊天只要读完摘要还能接上话，就达到了压缩的目的。Agent 还得接着用工具、改文件。检查一次压缩是否成功时，可以看六点。

1. 当前任务是什么，模型是否清楚？
2. 之前已经做过哪些工作？
3. 哪些约束仍然不能违反？
4. 文件和计划现在分别处于什么状态？
5. 模型还能否正确调用工具？
6. tool_use / tool_result 是否仍然完整，能否避免 API 因消息不配对而报错？

这就是为什么 ClaudeCode 压缩后要重新注入计划（plan）、技能（skills）、工具（tools）、MCP 和钩子（hooks）。

### 6. 上下文压缩落地建议

实现时，可以先从限制工具输出做起，等任务变长、历史增多，再逐步补上其余几层。

1. **先控制工具返回大小**

   所有工具都要有最大输出限制。大结果落盘，返回摘要和文件路径。

2. **增加工具结果清理**

   对旧的 shell 输出、搜索结果、文件内容做替换或裁剪。

3. **增加手动压缩（manual compact）**

   先让用户或上层调度决定什么时候压缩。

4. **增加自动压缩（auto compact）阈值**

   在上下文接近上限前自动触发，并预留压缩输出空间。

5. **增加会话记忆压缩（session memory compact）**

   长任务中优先用持续维护的会话记忆文件（session memory）进行压缩。

6. **增加压缩后上下文重建**

   把 plan、文件状态、工具说明、权限、skills、hooks 重新注入。

每加一层压缩，都要检查一遍工具调用和结果有没有被拆散，任务目标和验证状态有没有丢，以及模型还能不能接着执行。

## 四、Agent 工程会话恢复最佳实践

### 1. 问题背景

长任务要能中断，也要能接着做。下面这些情况都会用到会话恢复。

- 用户主动退出。
- 终端关闭。
- 网络中断。
- 进程崩溃。
- 模型流式输出被打断。
- 工具调用执行到一半。
- 子 Agent 任务未完成。
- 用户通过恢复命令（`/resume` 或 `--continue`）恢复旧任务。

如果只保存聊天文本，模型可能还记得要改什么，却不知道恢复后应该在哪个工作树里执行命令。因此，恢复会话还得把当时的工作环境一起还原。

### 2. ClaudeCode 源码体现

会话恢复主要在：

```text
src/utils/conversationRecovery.ts
src/utils/sessionRestore.ts
src/utils/sessionStorage.ts
src/main.tsx
```

核心入口包括：

```text
loadConversationForResume()
processResumedConversation()
loadTranscriptFromFile()
buildConversationChain()
deserializeMessagesWithInterruptDetection()
```

ClaudeCode 用 JSONL 格式的会话日志（transcript）记录消息。每条消息都有唯一标识（`uuid`）、父消息标识（`parentUuid`）、会话标识（`sessionId`）和时间戳（`timestamp`）等信息。

恢复时，先找出要继续的那条会话路径，再沿着消息之间的关系往回查。

```text
读取会话日志（transcript）
  → 找到叶子消息（leaf message）
  → 沿父消息标识（parentUuid）反向构建会话链（conversation chain）
  → 修复并行工具调用（tool_use）和工具结果（tool_result）分支
  → 清理不合法消息
  → 恢复 session 状态
  → 启动 REPL
```

### 3. 为什么需要父消息标识（parentUuid）

如果消息都按先后顺序写进日志，为什么还需要记录父消息？因为写入磁盘的顺序，未必就是对话展开的顺序。

- 一个 assistant turn 中有多个并行 tool_use。
- 每个 tool_use 对应不同 tool_result。
- streaming 输出会产生多个 assistant message。
- 子 Agent 和支线会话（sidechain）会产生分支。
- 压缩（compact）、历史裁剪（snip）、会话恢复（resume）都会改变可见历史。

直接按写入时间重放日志，可能混入别的分支上的消息，也可能漏掉并行工具的结果。父消息标识（`parentUuid`）记录了消息之间的因果关系。从叶子消息（leaf message）沿着父消息往前找，就能还原当前这条会话路径。

### 4. 恢复时需要修复半截状态

找齐消息后，还要检查中断时最后一轮有没有走完。ClaudeCode 在恢复时会做一轮修复。

- 过滤未完成的 tool_use。
- 过滤孤立的 thinking message。
- 过滤只有空白文本的 assistant message。
- 迁移旧 attachment 类型。
- 清理无效 permission mode。
- 检测是否是中断的 turn。
- 必要时插入 `Continue from where you left off.` 这类 meta message。
- 如果最后一条是 user message，补 synthetic assistant sentinel，保证 API 消息格式合法。

例如，一次 tool_use 还没结束，进程就退出了。如果原样恢复这段消息，下一次 API 调用可能直接报错。没有结束的 thinking 块也可能破坏消息格式。

### 5. 恢复的不只是消息列表（messages）

看 `processResumedConversation()` 可以发现，除了消息列表，ClaudeCode 还会恢复以下状态。

- session id。
- 会话日志（transcript）文件指针。
- cost 状态。
- agent setting。
- agent name / color。
- coordinator / normal mode。
- 工作树（worktree）目录。
- attribution state。
- file history。
- todo 状态。
- 上下文折叠提交日志（context collapse commit log）。
- 内容替换（content replacement）记录。
- skill state。

漏掉其中一项，后续执行就可能受影响。

- 工作树（worktree）没恢复，Agent 可能在错误的目录执行命令。
- 缺少 file history，就没法正确回滚或解释文件变化。
- todo 丢了，任务进度也就丢了。
- 没有恢复内容替换（content replacement）记录，旧工具结果可能重新占满窗口，破坏缓存和上下文。
- 如果缺了 agent setting，原来负责这项工作的专门 Agent 可能被换成默认 Agent。

### 6. 抽象出来的最佳实践

Agent 会话恢复至少要持久化四类数据：

| 类型 | 作用 |
|---|---|
| 消息链路 | 恢复对话和工具调用历史 |
| 任务状态 | 恢复 todo、plan、验证状态 |
| 工程状态 | 恢复当前工作目录（cwd）、工作树状态（worktree）、文件历史、权限 |
| 压缩状态 | 恢复压缩边界（compact boundary）、内容替换（content replacement）、上下文折叠（context collapse） |

日志格式建议使用追加写入式 JSONL（append-only JSONL）。

每条消息至少要有：

- 消息唯一标识（`uuid`）。
- 父消息标识（`parentUuid`）。
- 会话标识（`sessionId`）。
- 时间戳（`timestamp`）。
- 消息类型（`type`）。
- 消息内容（`content`）。
- 是否为支线会话（sidechain）。

日志即使能读出来，也要先校验，发现不完整的消息就修复。

### 7. 会话恢复落地建议

MVP 阶段可以先做：

```text
session.jsonl
  → 记录 user / assistant / tool_use / tool_result
  → 支持按会话标识（sessionId）加载
  → 恢复消息列表（messages）
```

进入长任务后，再逐步增加：

1. 消息唯一标识（`uuid`）和父消息标识（`parentUuid`）。
2. 通过叶子消息（leaf message）重建会话链（conversation chain）。
3. tool_use / tool_result 完整性校验。
4. 中断 turn 修复。
5. todo / plan 恢复。
6. 当前工作目录（cwd）和工作树（worktree）恢复。
7. file history 恢复。
8. 压缩边界（compact boundary）和内容替换（content replacement）恢复。
9. 支线会话（sidechain）和子 Agent（subagent）区分。
10. fork session 能力。

验收恢复功能时，至少要确认两件事。恢复后的第一次模型调用必须符合 API 的格式要求，Agent 所在的工作目录、任务状态和权限上下文也必须正确。

## 五、三者如何形成完整状态治理闭环

把一次长任务从头跟到尾，就能看到记忆管理、上下文压缩和会话恢复怎样接手彼此留下的状态。

```text
用户输入任务
  → Agent 执行工具
  → 工具结果和模型输出写入会话日志（transcript）
  → 后台会话记忆（SessionMemory）抽取关键进展
  → 上下文接近阈值时触发压缩
  → 压缩后重新注入可执行上下文
  → 会话退出时保留会话日志（transcript）和工程状态
  → 恢复会话（resume）时恢复消息链路和工作现场
  → Agent 继续执行任务
```

可以把 ClaudeCode 的解法抽象成下面这张表：

| 工程问题 | ClaudeCode 解法 | 可复用实践 |
|---|---|---|
| 长期信息不能每轮塞进提示词（Prompt） | `memdir` 记忆目录 | 长期记忆用索引 + 独立文件管理 |
| 当前任务进展容易在压缩中丢失 | 会话记忆（`SessionMemory`）后台抽取 | 会话记忆应周期性维护 |
| 工具结果太大 | 工具结果预算控制（tool result budget）/ 轻量压缩（microcompact） | 工具输出要有预算和清理机制 |
| 上下文接近上限 | `autoCompactIfNeeded` | 提前触发压缩，不等爆窗 |
| 临时摘要容易丢信息 | 会话记忆压缩（session memory compact） | 优先使用持续维护的摘要压缩历史 |
| 压缩后模型忘记执行环境 | 压缩后附件注入（post-compact attachments） | 压缩后重建计划（plan）、工具（tools）、技能（skills）、MCP |
| 进程退出后无法继续 | JSONL 格式的会话日志（transcript JSONL） | 会话日志必须可恢复 |
| 并行工具结果恢复错误 | 父消息标识（`parentUuid`）+ 链路恢复（chain recovery） | 用因果链恢复消息，不只按时间顺序 |
| 恢复后消息不合法 | deserialize repair | 恢复时修复半截 tool_use 和 thinking |
| 恢复后状态不一致 | `sessionRestore` | 恢复消息列表（messages）之外的工程状态 |

自己实现时，可以用三个问题划分模块的职责。

- 记忆解决“什么应该跨上下文保留”。
- 压缩解决“什么应该从活跃上下文移出”。
- 恢复解决“如何重新进入可执行现场”。

## 六、工程落地思考

如果自己实现一个长期运行的 Agent，我不会一开始就照搬 ClaudeCode 的整套系统。我更倾向于先把最基本的恢复做通，再根据任务中出现的问题逐步加功能。

### 1. MVP 阶段：先做会话日志（transcript）和简单恢复（resume）

最小可用系统先保证：

- 每轮用户、助手、工具调用（user / assistant / tool）都能写入 JSONL。
- 每条消息有会话标识（sessionId）和时间戳（timestamp）。
- 可以通过会话标识（sessionId）加载历史消息列表（messages）。
- 恢复后能继续调用模型。

做到这里，最基本的会话就可以从断点继续了。

### 2. 长任务阶段：加入任务状态外化

当 Agent 开始执行多步骤任务时，需要把状态写到上下文之外：

- todo。
- plan。
- 当前步骤。
- 已验证结果。
- 待处理风险。

下一轮需要这些信息时，直接从保存的状态中读取。

### 3. 工具结果膨胀阶段：加入轻量压缩（microcompact）

工具输出越来越长时，先处理占空间的结果。通常可以先做下面几项，再考虑更复杂的摘要。

- 工具返回结果设置最大长度。
- 大结果落盘。
- 返回摘要 + 文件路径。
- 旧工具结果替换成占位符。
- 保留最近几次关键工具结果。

### 4. 上下文接近上限阶段：加入自动压缩（auto compact）

触发自动压缩必须留出提前量。设置阈值和失败处理策略时，至少考虑以下因素。

- 模型上下文窗口。
- 压缩摘要需要的输出空间。
- 压缩失败兜底。
- 连续失败熔断。
- 压缩后 token 是否仍然过高。

### 5. 多轮长任务阶段：加入会话记忆文件（session memory）

任务可能持续几十轮，甚至跨天时，就需要在后台维护会话记忆文件（session memory）。更新时可以遵循下面几条原则。

- 不要每轮都总结。
- 根据 token 增量和工具调用次数触发。
- 用隔离后台 Agent 更新。
- 限制后台 Agent 只能读写记忆文件（memory）。
- 压缩时优先使用会话记忆（session memory）。

### 6. 多 Agent 阶段：加入父消息标识（parentUuid）和支线会话（sidechain）

开始支持子 Agent 或并行工具调用后，光按时间顺序记录消息已经不够了。要重建每条会话路径，还需要以下信息和能力。

- 消息唯一标识（`uuid`）。
- 父消息标识（`parentUuid`）。
- 支线会话（sidechain）标识。
- 叶子消息（leaf message）。
- 会话链（conversation chain）重建。

否则恢复会话（resume）时很容易恢复错上下文。

### 7. 工程化阶段：恢复完整工作现场

最后再补齐：

- 当前工作目录（cwd）和工作树（worktree）。
- file history。
- Agent 类型（agent type）。
- permissions。
- skills state。
- 压缩边界（compact boundary）。
- 内容替换（content replacement）。
- cost state。
- session metadata。

这些状态要和消息一起恢复。

## 七、工程落地中的坑

### 1. 把记忆（memory）写成任务日志

长期记忆文件（memory）只适合放稳定信息。每次任务的经过都写进去，文件会很快变大，以后的任务也会反复读到无关的旧记录。

### 2. 压缩只追求摘要短

如果压缩掉了决策、约束、验证状态和下一步计划，哪怕摘要再短，模型也只能靠猜测继续执行。

### 3. 工具结果没有预算

很多 Agent 把上下文窗口用完，原因是工具返回的内容太多。要在工具层就限制输出量，避免把大段日志、整份文件或大量搜索结果原样返回。

### 4. 恢复时只读消息列表（messages）

只把消息读回来，Agent 可能在错误目录里继续工作，也可能用错 Agent、权限或 todo 状态。

### 5. 忽略半截 tool_use

工具调用中途被打断，日志里可能留下未完成的 tool_use 或孤立的 thinking。恢复时必须先修复这些消息，否则下一次模型调用可能直接失败。

### 6. 没有压缩失败熔断

压缩也会失败。失败后如果每一轮都重试，既浪费大量 API 调用，又让用户没法继续任务。应当限制连续失败次数，并准备好替代方案。

## 八、补充：从上下文压缩走向上下文工程

历史太长时，压缩可以腾出空间。那么，空出来的地方要放什么？

这是上下文工程（Context Engineering）要处理的问题。每次调用模型之前，先挑出当前任务必需的、可以核实的信息，再按稳定程度分层组织，方便复用缓存。怎样取舍这些信息，既影响 token 成本，也影响模型能否遵守约束、选对工具并继续任务。

### 1. Claude Code 的上下文组装模型

从 `src/utils/systemPrompt.ts` 和 `src/utils/queryContext.ts` 可以看到，Claude Code 会按优先级把几部分内容组装成系统提示词。

```text
系统级稳定指令
  → 协调者或专用 Agent 指令
  → 项目规则与长期记忆
  → 工具定义、技能（Skills）、模型上下文协议（MCP）说明
  → 当前计划、权限模式、工作目录等运行时状态
  → 用户本轮输入、近期消息、工具结果
```

稳定、反复用到的内容排在前面，变化快、只在短期有效的内容放在后面。这样，模型先读到必须遵守的约定，提示词缓存（Prompt Cache）也能复用稳定的前缀。

### 2. 上下文工程的四个动作

| 动作 | 要解决的问题 | 推荐做法 |
|---|---|---|
| 选择 | 什么信息应该进入本轮 | 只加载当前任务、目录、工具和阶段真正需要的资料 |
| 排序 | 什么信息必须优先稳定 | 系统契约、权限边界、项目规则在前；动态结果在后 |
| 压缩 | 什么信息不必保留原文 | 清理旧工具输出，用会话记忆或摘要替代历史 |
| 重建 | 压缩或恢复后如何继续执行 | 重新注入计划、附件、工具、技能、MCP、钩子和权限状态 |

如果省略重建，模型即使读到了摘要，也不知道还能用哪些工具、当前处于哪种权限模式，哪些计划已经获批。

### 3. 提示词缓存会反向塑造架构

`src/services/api/promptCacheBreakDetection.ts` 会跟踪系统提示、工具集合和缓存控制字段的变化。规则、工具模式或长文本附件如果频繁变化，就会破坏缓存前缀。原本可以复用的大量输入 token，每一轮都得重新付费。

因此应当：

- 将稳定系统规则、工具参数模式（schema）和项目契约保持固定顺序。
- 将按需信息设计为附件、检索结果或技能，而不是全部塞进常驻提示。
- 避免每轮重写等价的动态指令；用稳定标识引用持久化状态。
- 在工具、MCP 或权限状态变化时，明确接受缓存失效，而不是隐性地让成本和延迟失控。

### 4. 上下文工程的落地路径

1. 先定义稳定的系统契约与项目规则，并保持其顺序稳定。
2. 将计划、待办、权限、工作目录、验证状态外化为结构化运行时状态。
3. 对文件、搜索、日志等高体积信息采用按需读取与输出预算。
4. 通过会话记忆和分层压缩管理长历史。
5. 在压缩、恢复、切换 Agent 后重建最小可执行上下文。
6. 监控输入 token、缓存读取量、工具选择失败率和压缩后返工率，持续调整上下文组成。

每次调用模型前都要检查，任务目标、硬性约束、当前状态和可以执行的操作，这一轮还能不能看见。不能指望模型碰巧记得。

## 九、最终沉淀

再看开头那个中途关闭终端的任务。重新打开会话后，Agent 能否沿着正确的消息链，回到原来的工作目录，认出哪些文件改过、哪些测试通过了，决定了这次恢复有没有用。

我从 ClaudeCode 源码里学到的，是把上下文窗口留给当前这一步推理。稳定的信息存进长期记忆文件（memory），阶段性进展写入会话记忆文件（session memory），大型工具结果设好预算、按需压缩，完整经过保存在会话日志（transcript）中。重新启动时，再把下一步执行需要的状态组装回来。
