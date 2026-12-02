import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np

def generate_presentation_charts(output_dir: str):
    os.makedirs(output_dir, exist_ok=True)
    
    # Chart 1: Safety Compliance Trend
    fig, ax = plt.subplots(figsize=(5.5, 3.2), dpi=200)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')
    
    days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    compliance = [78.5, 82.0, 85.4, 84.1, 91.2, 93.8, 96.2]
    target = [85.0] * 7
    
    ax.plot(days, compliance, marker='o', color='#10b981', linewidth=2.5, markersize=6, label='Site Compliance Rate (%)')
    ax.fill_between(days, compliance, 70, color='#10b981', alpha=0.15)
    ax.plot(days, target, linestyle='--', color='#f59e0b', linewidth=1.8, label='Target Threshold (85%)')
    
    ax.set_ylim(70, 100)
    ax.set_title('7-Day Safety Compliance Trajectory', fontsize=11, fontweight='bold', color='#0f172a', pad=10)
    ax.set_ylabel('Compliance Rate (%)', fontsize=9, color='#475569')
    ax.grid(True, linestyle=':', alpha=0.6, color='#cbd5e1')
    ax.legend(loc='lower right', fontsize=8, framealpha=0.9)
    
    for spine in ax.spines.values():
        spine.set_color('#cbd5e1')
    ax.tick_params(colors='#475569', labelsize=8)
    
    plt.tight_layout()
    chart1_path = os.path.join(output_dir, 'chart_compliance_trend.png')
    plt.savefig(chart1_path, dpi=200)
    plt.close()
    
    # Chart 2: PPE Violations Breakdown
    fig, ax = plt.subplots(figsize=(5.5, 3.2), dpi=200)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')
    
    categories = ['Hard Hat', 'Safety Vest', 'Boots', 'Harness', 'Eye Shield']
    violations = [42, 28, 19, 11, 7]
    bar_colors = ['#ef4444', '#f59e0b', '#3b82f6', '#8b5cf6', '#64748b']
    
    bars = ax.barh(categories, violations, color=bar_colors, height=0.55, edgecolor='#cbd5e1', linewidth=0.5)
    ax.set_title('OSHA Violations by Category (30 Days)', fontsize=11, fontweight='bold', color='#0f172a', pad=10)
    ax.set_xlabel('Incident Count', fontsize=9, color='#475569')
    ax.grid(True, axis='x', linestyle=':', alpha=0.6, color='#cbd5e1')
    
    for bar in bars:
        w = bar.get_width()
        ax.text(w + 1, bar.get_y() + bar.get_height()/2, f'{int(w)}', va='center', ha='left', fontsize=8, fontweight='bold', color='#1e293b')
        
    ax.set_xlim(0, 50)
    for spine in ax.spines.values():
        spine.set_color('#cbd5e1')
    ax.tick_params(colors='#475569', labelsize=8)
    
    plt.tight_layout()
    chart2_path = os.path.join(output_dir, 'chart_violations_breakdown.png')
    plt.savefig(chart2_path, dpi=200)
    plt.close()
    
    print("Charts generated:", chart1_path, chart2_path)
    return chart1_path, chart2_path

if __name__ == '__main__':
    generate_presentation_charts('backend/storage/reports')
