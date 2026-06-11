import { useEffect, useMemo, useState } from "react";
import "./App.css";

const STORAGE_KEY = "cardmind_cards_v1";
const DELETED_STORAGE_KEY = "cardmind_deleted_cards_v1";

const categories = ["学习", "编程", "历史", "设计", "阅读", "灵感"];

const emptyForm = {
  title: "",
  category: "学习",
  source: "",
  summary: "",
  tags: "",
  questions: "",
};

const demoCards = [
  {
    id: "demo-1",
    title: "什么是知识卡片？",
    category: "学习",
    source:
      "知识卡片是一种把复杂内容拆解成小单元的方法。每张卡片只记录一个核心观点，并配合摘要、关键词和复习问题，方便长期积累和复习。",
    summary:
      "知识卡片用于把复杂知识拆成小单元，每张卡片围绕一个核心观点，方便复习、搜索和长期积累。",
    tags: ["知识管理", "学习方法", "复习"],
    questions: ["这张卡片的核心观点是什么？", "它可以用在哪些学习场景？"],
    favorite: true,
    createdAt: new Date().toISOString(),
  },
];

function getInitialCards() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return demoCards;
    return JSON.parse(saved);
  } catch {
    return demoCards;
  }
}

function saveCards(cards) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  } catch {
    alert("保存失败：localStorage 可能已满，请尝试清除部分旧数据。");
  }
}

function getInitialDeletedCards() {
  try {
    const saved = localStorage.getItem(DELETED_STORAGE_KEY);
    if (!saved) return [];
    return JSON.parse(saved);
  } catch {
    return [];
  }
}

function saveDeletedCards(cards) {
  try {
    localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    alert("保存失败：localStorage 可能已满，请尝试清除部分旧数据。");
  }
}

function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `card-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function splitTags(value) {
  return value
    .split(/[,，、\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitQuestions(value) {
  return value
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function generateDraftFromSource(source) {
  const cleanText = source.trim().replace(/\s+/g, " ");

  const firstSentence =
    cleanText.split(/[。！？.!?]/).find(Boolean)?.slice(0, 28) ||
    "新的知识卡片";

  const summary =
    cleanText.length > 120 ? `${cleanText.slice(0, 120)}...` : cleanText;

  const words = cleanText
    .replace(/[，。！？；：、,.!?;:]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 2)
    .slice(0, 5);

  return {
    title: firstSentence,
    summary,
    tags: words.join("，"),
    questions:
      "这段内容最核心的观点是什么？\n我可以如何用自己的话解释它？\n它和我已有的知识有什么联系？",
  };
}

function buildAIPrompt(source) {
  return `请把下面这段内容整理成一张知识卡片，要求返回 JSON，不要输出多余解释。

JSON 格式：
{
  "title": "不超过25字的标题",
  "summary": "100字以内摘要",
  "tags": ["标签1", "标签2", "标签3"],
  "questions": ["复习问题1", "复习问题2", "复习问题3"]
}

原文：
${source}`;
}

function downloadFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function cardToMarkdown(card) {
  return `# ${card.title}

- 分类：${card.category}
- 标签：${card.tags.join("、")}
- 创建时间：${new Date(card.createdAt).toLocaleString()}

## 摘要

${card.summary}

## 原文

${card.source}

## 复习问题

${card.questions.map((q, index) => `${index + 1}. ${q}`).join("\n")}
`;
}

export default function App() {
  const [cards, setCards] = useState(getInitialCards);
  const [deletedCards, setDeletedCards] = useState(getInitialDeletedCards);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("全部");
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [showTrash, setShowTrash] = useState(false);

  useEffect(() => {
    saveCards(cards);
  }, [cards]);

  useEffect(() => {
    saveDeletedCards(deletedCards);
  }, [deletedCards]);

  const filteredCards = useMemo(() => {
    return cards
      .filter((card) => {
        const keyword = search.trim().toLowerCase();

        const matchesSearch =
          !keyword ||
          card.title.toLowerCase().includes(keyword) ||
          card.summary.toLowerCase().includes(keyword) ||
          card.source.toLowerCase().includes(keyword) ||
          card.tags.join(" ").toLowerCase().includes(keyword);

        const matchesCategory =
          categoryFilter === "全部" || card.category === categoryFilter;

        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  }, [cards, search, categoryFilter]);

  const selectedCard =
    cards.find((card) => card.id === selectedCardId) || filteredCards[0];

  const stats = {
    total: cards.length,
    favorite: cards.filter((card) => card.favorite).length,
    categories: new Set(cards.map((card) => card.category)).size,
    deleted: deletedCards.length,
  };

  function updateForm(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleGenerateDraft() {
    if (!form.source.trim()) {
      alert("请先输入原文内容。");
      return;
    }

    const draft = generateDraftFromSource(form.source);

    setForm((prev) => ({
      ...prev,
      title: prev.title || draft.title,
      summary: prev.summary || draft.summary,
      tags: prev.tags || draft.tags,
      questions: prev.questions || draft.questions,
    }));
  }

  async function handleCopyAIPrompt() {
    if (!form.source.trim()) {
      alert("请先输入原文内容。");
      return;
    }

    const prompt = buildAIPrompt(form.source);

    try {
      await navigator.clipboard.writeText(prompt);
      alert("AI 整理提示词已复制，可以粘贴到 Claude Code、Codex 或 ChatGPT 中使用。");
    } catch {
      console.log(prompt);
      alert("复制失败，提示词已输出到控制台。");
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!form.title.trim() || !form.source.trim()) {
      alert("标题和原文不能为空。");
      return;
    }

    const cardData = {
      title: form.title.trim(),
      category: form.category,
      source: form.source.trim(),
      summary: form.summary.trim(),
      tags: splitTags(form.tags),
      questions: splitQuestions(form.questions),
    };

    if (editingId) {
      setCards((prev) =>
        prev.map((card) =>
          card.id === editingId ? { ...card, ...cardData } : card
        )
      );

      setEditingId(null);
    } else {
      const newCard = {
        id: createId(),
        ...cardData,
        favorite: false,
        createdAt: new Date().toISOString(),
      };

      setCards((prev) => [newCard, ...prev]);
      setSelectedCardId(newCard.id);
    }

    setForm(emptyForm);
  }

  function handleEdit(card) {
    setEditingId(card.id);

    setForm({
      title: card.title,
      category: card.category,
      source: card.source,
      summary: card.summary,
      tags: card.tags.join("，"),
      questions: card.questions.join("\n"),
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleDelete(id) {
    const confirmed = confirm("确定要删除这张卡片吗？卡片将移动到回收站。");
    if (!confirmed) return;

    const cardToDelete = cards.find((card) => card.id === id);
    if (!cardToDelete) return;

    const deletedCard = {
      ...cardToDelete,
      deletedAt: new Date().toISOString(),
    };

    setCards((prev) => prev.filter((card) => card.id !== id));
    setDeletedCards((prev) => [deletedCard, ...prev]);

    if (selectedCardId === id) {
      setSelectedCardId(null);
    }

    if (editingId === id) {
      setEditingId(null);
      setForm(emptyForm);
    }
  }

  function handleRestore(id) {
    const cardToRestore = deletedCards.find((card) => card.id === id);
    if (!cardToRestore) return;

    const { deletedAt, ...restoredCard } = cardToRestore;

    setDeletedCards((prev) => prev.filter((card) => card.id !== id));
    setCards((prev) => [restoredCard, ...prev]);
  }

  function handlePermanentDelete(id) {
    const confirmed = confirm("确定要永久删除这张卡片吗？此操作不可恢复。");
    if (!confirmed) return;

    setDeletedCards((prev) => prev.filter((card) => card.id !== id));
  }

  function handleEmptyTrash() {
    if (deletedCards.length === 0) {
      alert("回收站已经是空的。");
      return;
    }
    const confirmed = confirm(
      `确定要清空回收站吗？将永久删除 ${deletedCards.length} 张卡片，此操作不可恢复。`
    );
    if (!confirmed) return;

    setDeletedCards([]);
  }

  function toggleFavorite(id) {
    setCards((prev) =>
      prev.map((card) =>
        card.id === id ? { ...card, favorite: !card.favorite } : card
      )
    );
  }

  function exportCard(card) {
    downloadFile(`${card.title}.md`, cardToMarkdown(card), "text/markdown");
  }

  function exportAllCards() {
    downloadFile(
      "cardmind-data.json",
      JSON.stringify(cards, null, 2),
      "application/json"
    );
  }

  function clearForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  return (
    <main className="app">
      <section className="hero">
        <div>
          <p className="eyebrow">CardMind</p>
          <h1>个人 AI 知识卡片库</h1>
          <p className="hero-text">
            把阅读、学习、灵感和资料整理成可搜索、可收藏、可导出的知识卡片。
          </p>
        </div>

        <button className="secondary-button" onClick={exportAllCards}>
          导出全部 JSON
        </button>
      </section>

      <section className="stats-grid">
        <article>
          <span>{stats.total}</span>
          <p>全部卡片</p>
        </article>

        <article>
          <span>{stats.favorite}</span>
          <p>收藏卡片</p>
        </article>

        <article>
          <span>{stats.categories}</span>
          <p>已有分类</p>
        </article>

        <article>
          <span>{stats.deleted}</span>
          <p>回收站</p>
        </article>
      </section>

      <section className="layout">
        <form className="card-form" onSubmit={handleSubmit}>
          <div className="section-title">
            <h2>{editingId ? "编辑卡片" : "新建卡片"}</h2>

            {editingId && (
              <button type="button" className="text-button" onClick={clearForm}>
                取消编辑
              </button>
            )}
          </div>

          <label>
            标题
            <input
              value={form.title}
              onChange={(event) => updateForm("title", event.target.value)}
              placeholder="例如：明代内阁制度的形成"
            />
          </label>

          <label>
            分类
            <select
              value={form.category}
              onChange={(event) => updateForm("category", event.target.value)}
            >
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            原文 / 笔记
            <textarea
              className="large-textarea"
              value={form.source}
              onChange={(event) => updateForm("source", event.target.value)}
              placeholder="把你看到的资料、笔记、文章片段粘贴到这里..."
            />
          </label>

          <div className="button-row">
            <button type="button" onClick={handleGenerateDraft}>
              本地生成草稿
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={handleCopyAIPrompt}
            >
              复制 AI 提示词
            </button>
          </div>

          <label>
            摘要
            <textarea
              value={form.summary}
              onChange={(event) => updateForm("summary", event.target.value)}
              placeholder="用几句话总结这张卡片..."
            />
          </label>

          <label>
            标签
            <input
              value={form.tags}
              onChange={(event) => updateForm("tags", event.target.value)}
              placeholder="用逗号分隔，例如：历史，制度，明朝"
            />
          </label>

          <label>
            复习问题
            <textarea
              value={form.questions}
              onChange={(event) => updateForm("questions", event.target.value)}
              placeholder="每行一个问题"
            />
          </label>

          <button className="primary-button" type="submit">
            {editingId ? "保存修改" : "保存卡片"}
          </button>
        </form>

        <section className="right-column">
          <section className="toolbar">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索标题、摘要、原文或标签..."
            />

            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option>全部</option>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <button
              className={`trash-toggle ${showTrash ? "active" : ""}`}
              onClick={() => setShowTrash((prev) => !prev)}
            >
              🗑️ 回收站
              {deletedCards.length > 0 && (
                <span className="trash-count">{deletedCards.length}</span>
              )}
            </button>
          </section>

          {showTrash && (
            <section className="trash-section">
              <div className="trash-header">
                <h3>回收站</h3>
                <button
                  className="danger-button"
                  onClick={handleEmptyTrash}
                  disabled={deletedCards.length === 0}
                >
                  清空回收站
                </button>
              </div>

              {deletedCards.length === 0 ? (
                <div className="empty-state">回收站是空的。</div>
              ) : (
                <div className="trash-card-list">
                  {deletedCards.map((card) => (
                    <article key={card.id} className="trash-card">
                      <div>
                        <span className="trash-card-category">{card.category}</span>
                        <h4>{card.title}</h4>
                        <p>{card.summary || "暂无摘要"}</p>
                        <p className="trash-deleted-at">
                          删除时间：{new Date(card.deletedAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="trash-card-actions">
                        <button onClick={() => handleRestore(card.id)}>
                          恢复
                        </button>

                        <button
                          className="danger-button"
                          onClick={() => handlePermanentDelete(card.id)}
                        >
                          永久删除
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="content-grid">
            <div className="card-list">
              {filteredCards.length === 0 && (
                <div className="empty-state">没有找到卡片，试试换个关键词。</div>
              )}

              {filteredCards.map((card) => (
                <article
                  key={card.id}
                  className={`knowledge-card ${
                    selectedCard?.id === card.id ? "active" : ""
                  }`}
                  onClick={() => setSelectedCardId(card.id)}
                >
                  <div className="card-topline">
                    <span>{card.category}</span>

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleFavorite(card.id);
                      }}
                    >
                      {card.favorite ? "★" : "☆"}
                    </button>
                  </div>

                  <h3>{card.title}</h3>
                  <p>{card.summary || "暂无摘要"}</p>

                  <div className="tag-row">
                    {card.tags.map((tag, index) => (
                      <span key={`${tag}-${index}`}>{tag}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>

            <aside className="detail-panel">
              {selectedCard ? (
                <>
                  <div className="detail-header">
                    <div>
                      <p className="eyebrow">{selectedCard.category}</p>
                      <h2>{selectedCard.title}</h2>
                    </div>

                    <button onClick={() => toggleFavorite(selectedCard.id)}>
                      {selectedCard.favorite ? "已收藏 ★" : "收藏 ☆"}
                    </button>
                  </div>

                  <section>
                    <h4>摘要</h4>
                    <p>{selectedCard.summary || "暂无摘要"}</p>
                  </section>

                  <section>
                    <h4>原文</h4>
                    <p className="source-text">{selectedCard.source}</p>
                  </section>

                  <section>
                    <h4>复习问题</h4>
                    <ol>
                      {selectedCard.questions.map((question, index) => (
                        <li key={`${question}-${index}`}>{question}</li>
                      ))}
                    </ol>
                  </section>

                  <section>
                    <h4>标签</h4>
                    <div className="tag-row">
                      {selectedCard.tags.map((tag, index) => (
                        <span key={`${tag}-${index}`}>{tag}</span>
                      ))}
                    </div>
                  </section>

                  <div className="button-row">
                    <button onClick={() => handleEdit(selectedCard)}>编辑</button>

                    <button
                      className="secondary-button"
                      onClick={() => exportCard(selectedCard)}
                    >
                      导出 Markdown
                    </button>

                    <button
                      className="danger-button"
                      onClick={() => handleDelete(selectedCard.id)}
                    >
                      删除
                    </button>
                  </div>
                </>
              ) : (
                <div className="empty-state">请选择一张卡片查看详情。</div>
              )}
            </aside>
          </section>
        </section>
      </section>
    </main>
  );
}