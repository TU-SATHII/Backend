const fs = require("fs");
const path = require("path");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const slugify = require("../utils/slugify");

/**
 * Sample starter chapters for flagship TU subjects so the
 * chapter-by-chapter sidebar viewer is immediately useful.
 */
const SAMPLE_CHAPTERS_BY_CODE = {
    CSC206: [
        {
            number: 1,
            title: "Introduction to Data Structures & Algorithms",
            summary: "Overview of ADTs, algorithm complexity, and Big-O notation.",
            content: `<h3>1.1 What is a Data Structure?</h3>
<p>A data structure is a systematic way of organizing and storing data so that operations such as searching, inserting, deleting, and updating can be performed efficiently.</p>
<h3>1.2 Abstract Data Type (ADT)</h3>
<p>An ADT defines a data type purely by its behavior (operations) rather than its concrete implementation. Common ADTs include List, Stack, Queue, Tree, and Graph.</p>
<h3>1.3 Asymptotic Analysis</h3>
<ul>
  <li><strong>Big-O (O):</strong> Upper bound (worst-case growth rate).</li>
  <li><strong>Omega (Ω):</strong> Lower bound (best-case growth rate).</li>
  <li><strong>Theta (Θ):</strong> Tight bound (average/exact growth rate).</li>
</ul>
<p><em>Exam Tip:</em> Always practice comparing O(1), O(log n), O(n), O(n log n), O(n²), and O(2ⁿ).</p>`
        },
        {
            number: 2,
            title: "Stack",
            summary: "LIFO structure, array/linked implementations, infix-postfix conversion.",
            content: `<h3>2.1 Concept of Stack</h3>
<p>A <strong>Stack</strong> follows the <strong>LIFO (Last In, First Out)</strong> principle. Insertion (<code>push</code>) and deletion (<code>pop</code>) occur only at one end called <code>TOP</code>.</p>
<h3>2.2 Core Operations</h3>
<ul>
  <li><code>push(x)</code> — Add item x to the top (check overflow).</li>
  <li><code>pop()</code> — Remove and return top item (check underflow).</li>
  <li><code>peek()</code> — Inspect top element without removing it.</li>
</ul>
<h3>2.3 Applications</h3>
<p>Function call stack, expression evaluation (postfix/prefix), infix-to-postfix conversion, balanced parentheses checking, and undo/redo history.</p>`
        },
        {
            number: 3,
            title: "Queue",
            summary: "FIFO queue, circular queue, deque, and priority queue.",
            content: `<h3>3.1 Concept of Queue</h3>
<p>A <strong>Queue</strong> follows the <strong>FIFO (First In, First Out)</strong> principle. Insertions happen at <code>REAR</code> and deletions happen at <code>FRONT</code>.</p>
<h3>3.2 Types of Queues</h3>
<ul>
  <li><strong>Linear Queue:</strong> Simple array queue; suffers from false overflow.</li>
  <li><strong>Circular Queue:</strong> Wraps around using modulo arithmetic <code>(rear + 1) % MAX</code>.</li>
  <li><strong>Priority Queue:</strong> Each element has a priority; highest priority served first.</li>
  <li><strong>Deque:</strong> Double-ended queue allowing insertion/deletion at both ends.</li>
</ul>`
        },
        {
            number: 4,
            title: "Linked Lists",
            summary: "Singly, doubly, and circular linked lists with pointer operations.",
            content: `<h3>4.1 Dynamic Memory Advantage</h3>
<p>Unlike arrays, linked lists allocate memory dynamically node-by-node. Each node contains a <strong>data field</strong> and a <strong>pointer</strong> to the next node.</p>
<h3>4.2 Variants</h3>
<ul>
  <li><strong>Singly Linked List:</strong> One-way traversal from <code>head</code> to <code>NULL</code>.</li>
  <li><strong>Doubly Linked List:</strong> Contains both <code>prev</code> and <code>next</code> pointers.</li>
  <li><strong>Circular Linked List:</strong> Last node links back to the first node.</li>
</ul>`
        },
        {
            number: 5,
            title: "Recursion",
            summary: "Base case, recursive case, Tower of Hanoi, and tail recursion.",
            content: `<h3>5.1 Elements of Recursion</h3>
<p>Every valid recursive function requires a <strong>base condition</strong> (stopping criteria) and a <strong>recursive step</strong> that moves toward the base condition.</p>
<h3>5.2 Classic Examples</h3>
<ul>
  <li>Factorial: <code>n! = n × (n-1)!</code></li>
  <li>Fibonacci Series: <code>F(n) = F(n-1) + F(n-2)</code></li>
  <li>Tower of Hanoi: Minimum moves = <code>2ⁿ - 1</code></li>
</ul>`
        },
        {
            number: 6,
            title: "Trees & Graphs",
            summary: "BST, AVL rotations, traversals, BFS/DFS, and shortest paths.",
            content: `<h3>6.1 Binary Search Tree (BST)</h3>
<p>For every node, keys in the left subtree are smaller and keys in the right subtree are larger. In-order traversal of a BST produces sorted output.</p>
<h3>6.2 Tree Traversals</h3>
<ul>
  <li><strong>Pre-order:</strong> Root → Left → Right</li>
  <li><strong>In-order:</strong> Left → Root → Right</li>
  <li><strong>Post-order:</strong> Left → Right → Root</li>
</ul>
<h3>6.3 Graph Algorithms</h3>
<p>BFS (uses Queue), DFS (uses Stack), Kruskal/Prim for Minimum Spanning Tree, and Dijkstra for single-source shortest path.</p>`
        }
    ],
    CSC110: [
        {
            number: 1,
            title: "Problem Solving with Computer",
            summary: "Algorithms, flowcharts, pseudocode, and program lifecycle.",
            content: `<h3>1.1 Steps in Problem Solving</h3>
<p>Problem analysis → Algorithm design → Flowchart/Pseudocode → Coding → Compilation → Testing & Debugging → Documentation.</p>
<h3>1.2 Compiler vs Interpreter</h3>
<p>C is a <strong>compiled</strong> language: source code (<code>.c</code>) is translated into machine code before execution, delivering fast performance.</p>`
        },
        {
            number: 2,
            title: "Elements of C",
            summary: "Keywords, identifiers, data types, operators, and I/O.",
            content: `<h3>2.1 Basic Structure of a C Program</h3>
<pre><code>#include &lt;stdio.h&gt;
int main() {
    printf("Hello, TU Sathi!");
    return 0;
}</code></pre>
<h3>2.2 Primary Data Types</h3>
<p><code>int</code> (integer), <code>float</code> (single precision), <code>double</code> (double precision), <code>char</code> (single character).</p>`
        },
        {
            number: 3,
            title: "Control Statements",
            summary: "if-else, switch, for, while, do-while, break, and continue.",
            content: `<h3>3.1 Branching</h3>
<p>Use <code>if / else if / else</code> for relational decisions and <code>switch</code> for discrete constant choices.</p>
<h3>3.2 Looping</h3>
<ul>
  <li><strong>for loop:</strong> Best when iteration count is known.</li>
  <li><strong>while loop:</strong> Entry-controlled loop.</li>
  <li><strong>do-while loop:</strong> Exit-controlled loop (runs at least once).</li>
</ul>`
        },
        {
            number: 4,
            title: "Functions, Arrays & Pointers",
            summary: "Modular programming, call by value/reference, pointer arithmetic.",
            content: `<h3>4.1 Functions</h3>
<p>Breaking a large program into smaller reusable functions improves readability, testing, and maintenance.</p>
<h3>4.2 Pointers</h3>
<p>A pointer stores the memory address of another variable. Use <code>&amp;</code> (address-of) and <code>*</code> (dereference) operators.</p>`
        }
    ],
    CACS101: [
        {
            number: 1,
            title: "Introduction to Computer Systems",
            summary: "Generations of computers, hardware components, and classification.",
            content: `<h3>1.1 Characteristics of Computers</h3>
<p>Speed, accuracy, diligence, versatility, storage capacity, and automation.</p>
<h3>1.2 Block Diagram of Computer</h3>
<p>Input Unit → CPU (ALU + CU + Registers) ↔ Primary Memory → Output Unit, supported by Secondary Storage.</p>`
        },
        {
            number: 2,
            title: "Computer Software & Operating Systems",
            summary: "System vs application software, OS functions, GUI vs CLI.",
            content: `<h3>2.1 Types of Software</h3>
<ul>
  <li><strong>System Software:</strong> OS, device drivers, utilities, compilers.</li>
  <li><strong>Application Software:</strong> Word processors, spreadsheets, web browsers, DBMS.</li>
</ul>
<h3>2.2 Functions of Operating System</h3>
<p>Process management, memory management, file management, device management, and user interface.</p>`
        },
        {
            number: 3,
            title: "Internet, Security & Office Tools",
            summary: "WWW, protocols, cyber threats, MS Word/Excel/PowerPoint basics.",
            content: `<h3>3.1 Internet Fundamentals</h3>
<p>Key concepts include IP addresses, DNS, HTTP/HTTPS, email protocols (SMTP, IMAP, POP3), and cloud computing.</p>
<h3>3.2 Computer Security</h3>
<p>Malware types (virus, worm, trojan, ransomware) and defensive practices (strong passwords, firewalls, backups, updates).</p>`
        }
    ],
    MGT201: [
        {
            number: 1,
            title: "Nature of Management",
            summary: "Concept, characteristics, levels, and managerial roles.",
            content: `<h3>1.1 Definition of Management</h3>
<p>Management is the process of planning, organizing, leading, and controlling organizational resources to achieve goals efficiently and effectively.</p>
<h3>1.2 Levels of Management</h3>
<ul>
  <li><strong>Top-level:</strong> Strategic decisions (CEO, Board).</li>
  <li><strong>Middle-level:</strong> Tactical execution (Department Heads).</li>
  <li><strong>Lower-level:</strong> Operational supervision (Supervisors, Team Leads).</li>
</ul>`
        },
        {
            number: 2,
            title: "Planning & Decision Making",
            summary: "Steps in planning, SWOT analysis, rational decision process.",
            content: `<h3>2.1 Importance of Planning</h3>
<p>Planning provides direction, reduces uncertainty, minimizes waste, and sets standards for controlling performance.</p>
<h3>2.2 Rational Decision-Making Steps</h3>
<p>Identify problem → Gather info → Generate alternatives → Evaluate alternatives → Select best option → Implement → Review feedback.</p>`
        },
        {
            number: 3,
            title: "Organizing, Leading & Controlling",
            summary: "Delegation, authority, motivation theories, and control cycle.",
            content: `<h3>3.1 Organizing</h3>
<p>Grouping tasks, assigning responsibilities, and delegating authority with clear accountability.</p>
<h3>3.2 Leading & Motivation</h3>
<p>Key theories include Maslow's Hierarchy of Needs, Herzberg's Two-Factor Theory, and McGregor's Theory X and Theory Y.</p>`
        }
    ]
};

/**
 * Automatically seeds initial courses, subjects, missing slugs, and starter chapters.
 */
async function autoSeedDatabase() {
    try {
        const coursesFile = path.join(__dirname, "../seeds/courses.json");
        const subjectsFile = path.join(__dirname, "../seeds/subjects.json");

        await Course.deleteMany({ name: { $in: ["bnn", "bph", "test", "demo"] } }).catch(() => {});

        const courseCount = await Course.countDocuments();
        if (courseCount === 0 && fs.existsSync(coursesFile)) {
            const raw = fs.readFileSync(coursesFile, "utf-8");
            const coursesData = JSON.parse(raw).map(c => ({ ...c, slug: c.slug || slugify(c.name) }));
            if (Array.isArray(coursesData) && coursesData.length > 0) {
                await Course.insertMany(coursesData);
                console.log(`🌱 Auto-seeded ${coursesData.length} courses into database.`);
            }
        } else {
            const bhmExists = await Course.findOne({ name: "BHM" });
            if (!bhmExists && fs.existsSync(coursesFile)) {
                const raw = fs.readFileSync(coursesFile, "utf-8");
                const coursesData = JSON.parse(raw);
                const bhmData = coursesData.find(c => c.name === "BHM");
                if (bhmData) {
                    await Course.findByIdAndUpdate(
                        bhmData._id,
                        { ...bhmData, slug: slugify(bhmData.name) },
                        { upsert: true }
                    );
                    console.log("🌱 Restored BHM course into database.");
                }
            }
        }

        const subjectCount = await Subject.countDocuments();
        if (subjectCount === 0 && fs.existsSync(subjectsFile)) {
            const raw = fs.readFileSync(subjectsFile, "utf-8");
            const subjectsData = JSON.parse(raw).map(s => ({ ...s, slug: s.slug || slugify(s.name) }));
            if (Array.isArray(subjectsData) && subjectsData.length > 0) {
                await Subject.insertMany(subjectsData);
                console.log(`🌱 Auto-seeded ${subjectsData.length} subjects into database.`);
            }
        }

        // Backfill missing slugs on existing courses
        const coursesWithoutSlug = await Course.find({ $or: [{ slug: { $exists: false } }, { slug: "" }, { slug: null }] });
        for (const c of coursesWithoutSlug) {
            c.slug = slugify(c.name);
            await c.save();
        }

        // Backfill missing slugs & starter chapters on existing subjects
        const allSubjects = await Subject.find({ status: "active" });
        let backfilledSlugs = 0;
        let seededChapters = 0;
        for (const s of allSubjects) {
            let changed = false;
            if (!s.slug) {
                s.slug = slugify(s.name);
                changed = true;
                backfilledSlugs++;
            }
            if ((!s.chapters || s.chapters.length === 0) && s.code && SAMPLE_CHAPTERS_BY_CODE[s.code.toUpperCase()]) {
                s.chapters = SAMPLE_CHAPTERS_BY_CODE[s.code.toUpperCase()].map(ch => ({
                    ...ch,
                    slug: slugify(ch.title),
                    order: ch.number
                }));
                changed = true;
                seededChapters++;
            }
            if (changed) {
                await s.save();
            }
        }
        if (backfilledSlugs > 0) {
            console.log(`🌱 Backfilled slugs on ${backfilledSlugs} subjects.`);
        }
        if (seededChapters > 0) {
            console.log(`🌱 Seeded starter chapters on ${seededChapters} subjects.`);
        }
    } catch (err) {
        console.warn("⚠️ Auto-seeding skipped or encountered error:", err.message);
    }
}

module.exports = autoSeedDatabase;
