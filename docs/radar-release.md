# Radar 发布流程

## 唯一发布任务与断点

同一仓库只允许一个启用的周更发布任务。迁移账号之前核查旧任务并暂停；观察、提醒任务只读。执行时重新读取 main HEAD、release manifest、对应的 Pages 部署及实际站点。如果本期已成功发布，结束本次运行并回报，无需再次生成或覆盖。如果发现其他发布正在进行（例如同一期开放 PR），先核实其状态，避免并行写入。不得倒退已上线期次。

## 候选 PR 和 QA

1. 以当前 main HEAD 创建 `qa/release-YYYYMMDD` 候选分支。全部业务文件在同一个候选 PR 内更新：新周更 JS、index.html（日期/加载顺序/缓存版本）、radar-release-manifest.json。如有必要，才修改 app。保留所有历史版本；使用按事件 ID 去重合并。
2. manifest 的历史 ID 必须来自发布前的实际完整档案。每期填写日期、两到四个重点 ID 和标题、新增事件数、新增搜索词及原有研究门槛。事件原始发生日不为迎合周更统计而修改。新周更 payload 在合并时设置 `currentRelease` 为本期原始新增 payload，其 end 与合并后的 WEEKLY.end 一致，确保首页统计按当期实际收录计算。
3. 在 PR 上等待 Radar Release QA 的 `prepublish-static` 和 `prepublish-browser` 成功，检查最新 PR head 和 base 是否发生移动。如发生移动，重新核对候选并重新运行 QA。不要直接 push main。不要减少 QA 阈值或修改检查以规避失败。
4. 仅在两项前置 QA 均 PASS 时合并 PR，核对 main SHA 与文件。等待该 SHA 对应 Pages 部署成功，以及 postpublish-static / postpublish-browser 均通过。浏览器检查两种视口、展开正文、实际链接、主题 Evidence、历史档案和检索。外部事实及来源独立性仍需在研究阶段人工或实际检索验证。
5. 业务发布完成仅在上述条件同时满足时报告；否则保留候选、错误日志和准确状态。禁止声明后台继续运行或用系统 Completed 替代验收。

## 仓库保护（需要 GitHub 管理权限）

在 main 分支规则中要求通过 PR 才能合并、要求 `prepublish-static` 和 `prepublish-browser` 状态成功、要求分支与 main 同步，不允许管理员或应用绕过规则，不要求人工 review（保持周更可以自动执行），禁止强推及删除 main。发布者不得拥有绕过权限。QA 对所有 PR 执行，因此非周更的维护 PR 也可通过正常检查。确认保护已实际启用后再恢复唯一发布任务。

2026-09-21 的临时修复和发布 workflow 已过时，源码由 Git 历史保留，不应重新启用。Daily Pharma News Update 仍为手动占位，不发布新闻。
