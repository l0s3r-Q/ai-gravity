import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="section">
      <div className="container narrow">
        <div className="empty-state">
          <span className="empty-icon">
            <Compass size={28} />
          </span>
          <span className="kicker">404 · LOST IN ORBIT</span>
          <h2>这个页面飘出了引力范围</h2>
          <p>你访问的页面不存在，或者已经搬迁。回到首页重新找到轨道吧。</p>
          <Link to="/" className="btn btn-primary">
            <ArrowLeft size={16} /> 返回首页
          </Link>
        </div>
      </div>
    </section>
  );
}
