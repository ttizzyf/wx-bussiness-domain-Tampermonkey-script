# 使用指南 📖

## 快速开始

### 第一步：安装 Tampermonkey

1. 访问 [Tampermonkey 官网](https://www.tampermonkey.net/)
2. 根据您的浏览器安装对应版本
   - Chrome: [Chrome Web Store](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
   - Firefox: [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/tampermonkey/)
   - Edge: [Microsoft Store](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)

### 第二步：安装脚本

1. 克隆或下载本仓库
   ```bash
   git clone https://github.com/YOUR_USERNAME/wx-helper.git
   cd wx-helper
   ```

2. 复制脚本内容
   - 打开 `wx-business-domain.js` 文件
   - 复制全部内容 (Ctrl+A, Ctrl+C)

3. 在 Tampermonkey 中创建新脚本
   - 点击浏览器中的 Tampermonkey 图标
   - 选择「管理面板」
   - 点击左侧的「+」号创建新脚本
   - 粘贴刚才复制的代码
   - 按 `Ctrl+S` 保存

### 第三步：使用脚本

#### 场景1：配置新域名

1. 登录 [微信公众平台](https://mp.weixin.qq.com/)
2. 进入：「开发」→「开发管理」→「开发设置」
3. 找到「业务域名」，点击「修改」
4. 在弹窗中点击「批量助手」按钮
5. 输入域名列表（每行一个）：
   ```
   https://api.example.com
   https://cdn.example.com
   https://static.example.com
   ```
6. 点击「开始批量处理」
7. 等待校验完成后，手动点击「保存」

#### 场景2：更新现有域名

1. 按照上述步骤打开域名配置弹窗
2. 脚本会自动跳过已存在的域名
3. 仅添加新的、通过校验的域名

## 常见问题

### Q: 校验总是失败怎么办？
A:
- 确保域名可以正常访问
- 检查校验文件是否可以下载
- 尝试手动访问 `https://您的域名/校验文件名.txt`

### Q: 找不到「批量助手」按钮？
A:
- 确保已打开业务域名配置弹窗
- 刷新页面重试
- 检查 Tampermonkey 中脚本是否启用

### Q: 为什么有些域名没有自动填充？
A:
- 只有通过校验的域名才会自动填充
- 未通过校验的域名会在日志中显示原因
- 可以手动添加未通过校验的域名，但可能影响小程序访问

### Q: 脚本安全吗？
A:
- 脚本是开源的，您可以检查每一行代码
- 仅在微信公众平台页面运行
- 不会收集或上传任何用户数据

## 视频教程

（您可以在这里添加录屏或截图说明）

## 高级用法

### 自定义配置

您可以通过修改脚本中的以下参数来调整行为：

```javascript
// 超时设置（毫秒）
const TIMEOUT = 5000;

// 请求间隔（毫秒）
const REQUEST_DELAY = 100;

// 最大重试次数
const MAX_RETRIES = 3;
```

### 日志查看

脚本执行过程中会在弹窗中显示详细日志：
- 🚀 任务开始
- 🔍 域名校验中
- ✅ 校验通过
- ❌ 校验失败
- 📝 域名填充
- ✅ 任务完成

## 技术支持

如果遇到问题：

1. 查看 Tampermonkey 控制台：
   - 按F12打开开发者工具
   - 切换到 Console 标签
   - 查看是否有错误信息

2. 提交 Issue：
   - 包含浏览器版本信息
   - 提供错误截图
   - 描述操作步骤

---

💡 **提示**: 建议先在测试环境验证域名配置，确认无误后再在生产环境使用。