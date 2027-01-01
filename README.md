# ModuleBase

各应用的站源模块仓库，按应用分目录存放。

- `GuoApp/`：原 GuoApp 的在线站源模块，索引为 `GuoApp/index.json`，模块源码位于 `GuoApp/source/<id>/`，由 MegaGuo 模块商店读取。

## GuoApp

修改或新增模块后运行：

```sh
python3 GuoApp/build_index.py
```

脚本会依据各模块的 `manifest.json` 与 `main.js` 重新计算校验并生成 `GuoApp/index.json`。

## 站源模块开发引导

**站源模块开发引导参考文件见 [MODULE_DEVELOPMENT.md](MODULE_DEVELOPMENT.md)**（与 `ctrol/MegaGuo` 仓库保持同步），涵盖清单字段、入口函数、能力表、宿主 `host` 接口、动态域名、浏览器会话、账号登录、BT 磁力与 `moduletool` 调试方法；最小示例见 `ctrol/MegaGuo/native/module_example/jsexample`。
