## 这是什么

JDK 是 Java 的“总工具箱”，里面有编译器、运行环境和一堆工具；IDEA 是帮你写代码、编译、调试的“智能工作台”。这一步的目标很简单：能在自己电脑上把一段 `.java` 代码真正跑起来。

生活化类比：JDK 像厨房里整套厨具（刀、灶、锅），IDEA 像站在旁边的助手——菜你手工也能切，但有助手会更快、更不容易切到手。

## 原理

### 1. 三个名词的关系

| 名称 | 全称 | 作用 | 里面有啥 |
|---|---|---|---|
| JVM | Java Virtual Machine | 真正执行字节码的虚拟机 | 解释器、JIT、垃圾回收 |
| JRE | Java Runtime Environment | 让程序能跑起来的最小环境 | JVM + 核心类库 |
| JDK | Java Development Kit | 让程序能被开发出来 | JRE + javac + javadoc + jdb 等工具 |

包含关系：`JDK ⊃ JRE ⊃ JVM`。做后端开发装 JDK 就够，因为它已经包含 JRE 和 JVM。

### 2. 从源码到运行的完整链路

```
HelloWorld.java
      │  javac HelloWorld.java   （编译器：检查语法，翻译成字节码）
      ▼
HelloWorld.class（字节码，不是机器码！）
      │  java HelloWorld          （启动 JVM，加载类，执行 main）
      ▼
    JVM  ──▶  操作系统（Windows / Linux / macOS）
```

关键点：`.class` 是一种“中间语言”，JVM 负责把同一份字节码在不同系统上执行，这就是“一次编写，到处运行”。负责跨平台的是 **JVM**，不是编译器。

### 3. 环境变量的作用

- `JAVA_HOME`：告诉 IDEA、Maven、Tomcat 等工具“JDK 装在哪”
- `PATH`：让命令行输入 `java`、`javac` 时能找到可执行文件

查找流程：

```
输入 java → 系统按 PATH 中的目录依次查找 → 命中 $JAVA_HOME/bin/java → 执行
```

### 4. IDEA 的项目结构（先建立印象，后面 Maven 会重构它）

```
MyProject/
├── .idea/                # IDEA 自己的配置，不建议手改
├── src/                  # 源代码根目录
│   └── HelloWorld.java
├── out/                  # 编译输出，.class 文件放在这里
└── MyProject.iml         # 模块配置
```

IDEA 点“运行”时，本质上是替你在后台执行 `javac` + `java`，只是把中间步骤藏起来了。

## 实际应用

场景：新人入职第一天，任务是把 HelloWorld 跑起来，确认开发环境通了。

### 1. 在 Ubuntu 下安装 JDK

> ⚠️ 风险提示：下面命令会修改系统软件包，属于修改系统配置的操作。建议先在 **Ubuntu 虚拟机**里练习；执行前确认不是生产机器。修改 `~/.bashrc` 等配置文件前一定先备份。

```bash
sudo apt update                        # 刷新软件源索引
sudo apt install -y openjdk-17-jdk     # 安装 JDK 17（注意是 -jdk）
java -version                          # 应看到 openjdk version "17.x"
javac -version                         # 验证编译器是否存在
which java                             # 查看当前实际使用的 java 路径，排查多版本冲突
```

逐行说明：
- `apt install openjdk-17-jdk`：带 `jdk` 才是完整开发包；装成 `openjdk-17-jre` 就没有 `javac`。
- `which java`：一台机器可能装了多个 JDK，用它确认默认用的是哪一个。

### 2. 配置环境变量（可选但推荐）

```bash
echo $JAVA_HOME        # 先看是否已设置
ls /usr/lib/jvm        # 查看 JDK 实际安装目录
cp ~/.bashrc ~/.bashrc.bak      # 改之前先备份，改坏了能恢复
```

备份后在 `~/.bashrc` 末尾追加一行 `export JAVA_HOME=...`（指向上面看到的目录），再执行 `source ~/.bashrc` 让它生效。如果改错了，用备份文件覆盖回去即可。

### 3. 命令行编译运行

文件 `HelloWorld.java`：

```java
public class HelloWorld {
    public static void main(String[] args) {
        System.out.println("Hello, Java Web!");
    }
}
```

逐段解释：
- `public class HelloWorld`：类名必须与文件名 `HelloWorld.java` 完全一致，大小写也算。
- `public static void main(String[] args)`：JVM 的入口方法，少一个关键字都跑不起来。
- `System.out.println(...)`：向控制台输出一行。

```bash
cd ~/java-demo
javac HelloWorld.java      # 生成 HelloWorld.class
ls                         # 确认 .class 已出现
java HelloWorld            # 执行：后面跟类名，不带 .class
```

### 4. 在 IDEA 中运行

1. `New Project` → 选择 Java → 在 SDK 处选择刚装的 JDK 17。
2. 在 `src` 下新建类 `HelloWorld`，粘贴上面的代码。
3. 点击 `main` 方法左侧的绿色三角 → `Run 'HelloWorld.main()'`
4. 底部 Run 窗口出现 `Hello, Java Web!`，说明链路打通。

IDEA 带来的三个便利：语法补全、编译错误即时提示、断点调试（在行号旁点个红点，用 Debug 模式运行，程序会停在那里让你看变量）。

## 常见误区

1. **装了 JRE 却想用 `javac`**：`javac` 只存在于 JDK 中，报 `command not found` 时先确认装的是 `-jdk`。
2. **文件名与类名不一致**：把 `public class HelloWorld` 写进 `Test.java`，`javac` 会直接报错；另外 `java HelloWorld.class` 也是错的，`java` 后面跟的是类名。
3. **IDEA 里 SDK 与语言级别不匹配 / 打开方式不对**：项目 SDK 选 17 但 Language Level 设成 8，会出现“代码没错却报红”；直接双击 `.java` 文件打开而不是打开项目根目录，会导致索引混乱、无法运行。应检查 `File → Project Structure → Project SDK`，并用 `Open` 指向项目根目录。

## 动手练习

**练习 1（动手）**：在 Ubuntu 虚拟机的 `~/java-demo` 目录下，不用 IDEA，只用命令行编译运行一个类 `Calc.java`，让它打印出 `java -version` 看到的版本号字符串（先用普通 `System.out.println` 打印一句话跑通即可）。然后把这个类放进 IDEA 项目的 `src` 下再运行一次，观察 `out/` 目录里多出了什么文件。

**练习 2（思考）**：如果 JVM 不存在，同一份 `.class` 还能直接在不同操作系统上运行吗？请推一推：“跨平台”这件事到底由谁负责——是编译阶段解决的，还是运行阶段解决的？

## 检查理解

- **问题 1**：为什么说“装了 JDK 就不用再单独装 JRE”？请用 JDK / JRE / JVM 的包含关系回答。
- **问题 2**：`javac HelloWorld.java` 和 `java HelloWorld` 两条命令分别做了什么事？如果只执行后者会发生什么？

答完可以把答案发给 AI 导师提交，我会逐条点评并指出知识漏洞；如果这两题卡住了，建议先回头再看一遍“原理”部分的 1、2 两小节。
