import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** 설명 미리보기. 안에 적힌 HTML 은 실행하지 않고 글자로 보여줍니다. */
export default function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      }}
    >
      {text}
    </ReactMarkdown>
  )
}
