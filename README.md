# ModuleBase

各应用的站源模块仓库，按应用分目录存放。

- `GuoApp/`：原 GuoApp 的在线站源模块，索引为 `GuoApp/index.json`，模块源码位于 `GuoApp/source/<id>/`，由 MegaGuo 模块商店读取。

## GuoApp

修改或新增模块后运行：

```sh
python3 GuoApp/build_index.py
```

脚本会依据各模块的 `manifest.json` 与 `main.js` 重新计算校验并生成 `GuoApp/index.json`。
